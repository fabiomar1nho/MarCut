// Exportação: SRT, VTT e vídeo (canvas + áudio mixado, gravado em tempo real com MediaRecorder).
import { state, els } from './state.js';
import { formatSrtTime, downloadText } from './utils.js';
import { getSubtitleAt, timelineCues } from './cue-model.js';
import { renderSubtitle } from './subtitle-renderer.js';
import { seek, play, pause, initGraph } from './engine.js';
import { refreshSelection } from './editor.js';
import { referenceVideoMedia } from './project.js';
import { fixWebmDuration } from './webm-fix.js';

const QUALITY = {
  high:   { bpp: 0.12, audio: 192000 },
  medium: { bpp: 0.07, audio: 128000 },
  low:    { bpp: 0.04, audio: 96000 }
};

const FORMATS = [
  ['video/webm;codecs=vp9,opus', 'WebM · VP9 (recomendado)'],
  ['video/webm;codecs=vp8,opus', 'WebM · VP8'],
  ['video/mp4;codecs=avc1,mp4a.40.2', 'MP4 · H.264'],
  ['video/mp4', 'MP4 (codec definido pelo navegador)'],
  ['video/webm', 'WebM']
];

function supportedFormats() {
  const ok = FORMATS.filter(([m]) => window.MediaRecorder?.isTypeSupported?.(m));
  const hasAvc = ok.some(([m]) => m.includes('avc1'));
  const hasCodecWebm = ok.some(([m]) => m.startsWith('video/webm;'));
  return ok.filter(([m]) => !(m === 'video/mp4' && hasAvc) && !(m === 'video/webm' && hasCodecWebm));
}

const even = n => Math.max(2, Math.round(n / 2) * 2);

export function initExport() {
  const $ = id => document.getElementById(id);
  const status = msg => { els.exportStatus.textContent = msg; };
  const btnVideo = $('btn-dl-webm');
  const btnCancel = $('btn-cancel-export');
  const progBox = $('export-progress');
  const progFill = $('export-progress-fill');
  const settingsBox = $('export-settings');
  let cancelRequested = false;

  // ----- Opções -----
  const fmtSel = $('exp-format');
  const fillFormats = () => {
    const list = supportedFormats();
    const keep = fmtSel.value;
    fmtSel.replaceChildren(...list.map(([m, label]) => { const o = document.createElement('option'); o.value = m; o.textContent = label; return o; }));
    if (!list.length) { const o = document.createElement('option'); o.textContent = 'Sem suporte neste navegador'; o.value = ''; fmtSel.appendChild(o); }
    if (keep && list.some(([m]) => m === keep)) fmtSel.value = keep;
  };

  // Plano de renderização a partir das opções escolhidas.
  function plan() {
    const m = referenceVideoMedia();
    if (!m) return null;
    const targetH = +$('exp-res').value || m.height;
    const H = even(targetH);
    const W = even((m.width / m.height) * H);
    const fps = +$('exp-fps').value;
    const q = QUALITY[$('exp-quality').value];
    const bitrate = Math.round(Math.min(25e6, Math.max(0.8e6, W * H * fps * q.bpp)));
    return { W, H, fps, bitrate, audioBitrate: q.audio, mime: fmtSel.value };
  }

  function updateEstimate() {
    const pl = plan();
    $('exp-estimate').textContent = pl
      ? `${pl.W}×${pl.H} · ${pl.fps} fps · ~${(pl.bitrate / 1e6).toFixed(1)} Mbps · tamanho estimado ≈ ${(((pl.bitrate + pl.audioBitrate) * state.duration) / 8 / 1048576).toFixed(1)} MB`
      : 'Adicione um vídeo à timeline para exportar imagem.';
  }
  ['exp-res', 'exp-quality', 'exp-fps', 'exp-format'].forEach(id => $(id).addEventListener('change', updateEstimate));

  $('btn-open-export').addEventListener('click', () => {
    if (!state.exporting) status('');
    fillFormats();
    updateEstimate();
    els.exportModal.classList.add('open');
  });
  $('btn-close-export').addEventListener('click', () => {
    if (state.exporting) { status('Exportação em andamento. Cancele para fechar.'); return; }
    els.exportModal.classList.remove('open');
  });

  // ----- Legendas -----
  $('btn-dl-srt').addEventListener('click', () => {
    const segs = timelineCues();
    if (!segs.length) { status('Nenhuma legenda para exportar.'); return; }
    const srt = segs.map((c, i) => `${i + 1}\n${formatSrtTime(c.start)} --> ${formatSrtTime(c.end)}\n${c.text}\n`).join('\n');
    downloadText('legendas.srt', srt);
    status('Arquivo .SRT gerado!');
  });
  $('btn-dl-vtt').addEventListener('click', () => {
    const segs = timelineCues();
    if (!segs.length) { status('Nenhuma legenda para exportar.'); return; }
    const vtt = 'WEBVTT\n\n' + segs.map(c => `${formatSrtTime(c.start).replace(',', '.')} --> ${formatSrtTime(c.end).replace(',', '.')}\n${c.text}\n`).join('\n');
    downloadText('legendas.vtt', vtt);
    status('Arquivo .VTT gerado!');
  });

  btnCancel.addEventListener('click', () => { cancelRequested = true; });

  // ----- Vídeo -----
  btnVideo.addEventListener('click', async () => {
    if (state.exporting) return;
    const pl = plan();
    if (!state.clips.length || !pl) { status('Adicione ao menos um vídeo à faixa de vídeo (áudio puro não gera imagem).'); return; }
    if (!window.MediaRecorder || !pl.mime) { status('Este navegador não suporta gravação de vídeo (MediaRecorder).'); return; }

    state.exporting = true;
    refreshSelection(); // desabilita desfazer/refazer
    cancelRequested = false;
    btnVideo.disabled = true;
    settingsBox.querySelectorAll('select').forEach(s => { s.disabled = true; });
    btnCancel.style.display = 'flex';
    progBox.style.display = 'block';
    progFill.style.width = '0%';

    const v = els.video;
    const prevTime = state.time;
    let g = null, recorder = null, wakeLock = null;
    let hiddenPaused = false;
    let activeMs = 0, segStart = 0;
    const chunks = [];
    let bytes = 0;

    const onVisibility = () => {
      if (!state.exporting || !recorder) return;
      if (document.hidden && !hiddenPaused) {
        // A aba oculta congela o desenho dos quadros: pausa tudo (arquivo contínuo, sem trecho parado).
        hiddenPaused = true;
        activeMs += performance.now() - segStart;
        pause();
        if (recorder.state === 'recording') recorder.pause();
        status('Exportação pausada: volte a esta aba para continuar.');
      } else if (!document.hidden && hiddenPaused) {
        hiddenPaused = false;
        if (recorder.state === 'paused') recorder.resume();
        segStart = performance.now();
        play();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    try {
      try { wakeLock = await navigator.wakeLock?.request('screen'); } catch (_) { /* opcional */ }
      const { W, H, fps } = pl;
      const s = state.style;

      status('Preparando fontes e áudio...');
      await seek(0);
      try { await Promise.all([400, 700].map(w => document.fonts.load(`${w} 32px '${s.fontFamily}'`))); } catch (_) { /* usa fallback */ }

      const canvas = document.createElement('canvas');
      canvas.width = W; canvas.height = H;
      const ctx = canvas.getContext('2d');

      g = initGraph();
      if (!g) throw new Error('Web Audio indisponível neste navegador.');
      await g.ctx.resume();
      g.monitor.gain.value = 0; // não toca no alto-falante durante a gravação

      const stream = new MediaStream([
        ...canvas.captureStream(fps).getVideoTracks(),
        ...g.dest.stream.getAudioTracks()
      ]);
      recorder = new MediaRecorder(stream, { mimeType: pl.mime, videoBitsPerSecond: pl.bitrate, audioBitsPerSecond: pl.audioBitrate });
      recorder.ondataavailable = e => { if (e.data?.size) { chunks.push(e.data); bytes += e.data.size; } };
      const stopped = new Promise(res => { recorder.onstop = res; });

      const drawFrame = () => {
        ctx.fillStyle = '#000';
        ctx.fillRect(0, 0, W, H);
        if (state.activeClipId && v.readyState >= 2 && v.videoWidth) {
          const sc = Math.min(W / v.videoWidth, H / v.videoHeight); // contain (letterbox)
          const dw = v.videoWidth * sc, dh = v.videoHeight * sc;
          ctx.drawImage(v, (W - dw) / 2, (H - dh) / 2, dw, dh);
        }
        const sub = getSubtitleAt(state.time);
        if (sub) renderSubtitle(ctx, W, H, sub, s); // MESMO renderizador do preview
      };
      drawFrame();
      recorder.start(500);
      segStart = performance.now();
      await play();
      const t0 = performance.now();

      await new Promise(resolve => {
        const loop = () => {
          if (cancelRequested) return resolve();
          if (hiddenPaused) { requestAnimationFrame(loop); return; }
          if (!state.playing) return resolve();
          drawFrame();
          const pct = state.duration ? Math.min(100, (state.time / state.duration) * 100) : 0;
          progFill.style.width = `${pct}%`;
          const left = Math.max(0, state.duration - state.time);
          status(`Renderizando... ${Math.floor(pct)}% · restam ~${Math.ceil(left)} s · ${(bytes / 1048576).toFixed(1)} MB · mantenha esta aba visível`);
          requestAnimationFrame(loop);
        };
        requestAnimationFrame(loop);
      });

      drawFrame();
      pause();
      if (!hiddenPaused) activeMs += performance.now() - segStart;
      if (recorder.state !== 'inactive') recorder.stop();
      await stopped;

      if (cancelRequested) {
        status('Exportação cancelada.');
      } else {
        status('Finalizando arquivo...');
        const isWebm = pl.mime.includes('webm');
        let blob = new Blob(chunks, { type: pl.mime.split(';')[0] });
        if (isWebm) blob = await fixWebmDuration(blob, activeMs); // grava a duração no cabeçalho
        const ext = isWebm ? 'webm' : 'mp4';
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = `video-legendado.${ext}`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 60000);
        progFill.style.width = '100%';
        status(`Vídeo .${ext.toUpperCase()} gerado! ${pl.W}×${pl.H} · ${(blob.size / 1048576).toFixed(1)} MB · levou ${Math.round((performance.now() - t0) / 1000)} s`);
      }
    } catch (err) {
      status(`Erro na exportação: ${err.message || err}`);
      if (recorder && recorder.state !== 'inactive') { try { recorder.stop(); } catch (_) { /* já parado */ } }
    } finally {
      document.removeEventListener('visibilitychange', onVisibility);
      try { await wakeLock?.release(); } catch (_) { /* ignora */ }
      if (g) g.monitor.gain.value = 1;
      pause();
      state.exporting = false;
      await seek(prevTime);
      refreshSelection();
      btnVideo.disabled = false;
      settingsBox.querySelectorAll('select').forEach(s => { s.disabled = false; });
      btnCancel.style.display = 'none';
      setTimeout(() => { if (!state.exporting) progBox.style.display = 'none'; }, 2500);
    }
  });
}
