// Painel "Editar" (propriedades do clipe), lista de mídias e estado da barra de ferramentas.
import { state, els } from './state.js';
import { getClip, getMedia, clipLen, MIN_SPEED, MAX_SPEED } from './project.js';
import { formatTime } from './utils.js';
import { canUndo, canRedo } from './history.js';
import {
  addClipFromMedia, splitAtPlayhead, deleteSelectedClip, changeSpeed, changeDuration, changeTrim,
  trimStartToPlayhead, trimEndToPlayhead, moveSelected, duplicateSelected, doUndo, doRedo,
  changeVolume, toggleSelectedMute, detachSelectedAudio
} from './editor.js';
import { previewVolume } from './engine.js';
import { layoutStage, showZoomControls } from './viewport.js';

const $ = id => document.getElementById(id);
const fmt = v => (+v).toFixed(2);

function setValue(input, value) {
  if (document.activeElement !== input) input.value = value;
}

export function renderClipPanel() {
  const c = getClip(state.selectedClipId);
  $('clip-empty').style.display = c ? 'none' : 'block';
  $('clip-controls').style.display = c ? 'flex' : 'none';
  if (!c) return;
  const m = getMedia(c.mediaId);
  $('clip-name').textContent = `${m?.name || 'Clipe'} · faixa ${c.track}`;
  setValue($('clip-speed'), c.speed);
  $('clip-speed-val').textContent = `${+c.speed.toFixed(2)}×`;
  document.querySelectorAll('.speed-preset').forEach(b =>
    b.classList.toggle('active', Math.abs(+b.dataset.speed - c.speed) < 1e-6));
  const vol = Math.round((c.volume ?? 1) * 100);
  setValue($('clip-volume'), vol);
  $('clip-volume-val').textContent = c.mute ? 'mudo' : `${vol}%`;
  $('btn-clip-mute').textContent = c.mute ? 'Ativar som do clipe' : 'Silenciar clipe';
  $('btn-clip-mute').classList.toggle('active', !!c.mute);
  $('btn-clip-detach').style.display = state.tracks.find(t => t.id === c.track)?.kind === 'video' && m?.width ? '' : 'none';
  const inEl = $('clip-in'), outEl = $('clip-out'), durEl = $('clip-dur');
  inEl.max = outEl.max = m?.duration ?? '';
  setValue(inEl, fmt(c.in));
  setValue(outEl, fmt(c.out));
  setValue(durEl, fmt(clipLen(c)));
  const sibs = state.clips.filter(o => o.track === c.track).sort((a, b) => a.tStart - b.tStart);
  const idx = sibs.indexOf(c);
  $('btn-clip-left').disabled = idx <= 0;
  $('btn-clip-right').disabled = idx >= sibs.length - 1;
}

export function renderMediaList() {
  const box = $('media-list');
  box.replaceChildren();
  state.media.forEach(m => {
    const row = document.createElement('div');
    row.className = 'media-item';
    const info = document.createElement('div');
    info.className = 'media-item-info';
    const name = document.createElement('div');
    name.className = 'media-item-name';
    name.textContent = m.name;
    const meta = document.createElement('div');
    meta.className = 'media-item-meta';
    meta.textContent = `${formatTime(m.duration)} · ${m.width ? `${m.width}×${m.height}` : 'Áudio'}`;
    info.append(name, meta);
    const mk = (label, kind, aria) => {
      const b = document.createElement('button');
      b.className = 'btn-ghost';
      b.textContent = label;
      b.setAttribute('aria-label', aria);
      b.addEventListener('click', () => addClipFromMedia(m.id, kind));
      return b;
    };
    row.append(info);
    if (m.width) row.append(mk('+ Vídeo', 'video', `Adicionar ${m.name} à faixa de vídeo`));
    row.append(mk(m.width ? '+ Só áudio' : '+ Áudio', 'audio', `Adicionar o áudio de ${m.name} à faixa de áudio`));
    box.appendChild(row);
  });
}

// Habilita/desabilita botões conforme o estado atual.
export function renderToolbar() {
  const hasClips = state.clips.length > 0;
  $('btn-undo').disabled = !canUndo() || state.exporting;
  $('btn-redo').disabled = !canRedo() || state.exporting;
  $('btn-split').disabled = !hasClips;
  $('btn-delete-clip').disabled = !state.selectedClipId;
  $('btn-delete-cue').disabled = !state.cues.some(c => c.id === state.selectedCueId);
  $('btn-add-cue').disabled = !hasClips;
  els.playBtn.disabled = !hasClips;
  els.transcribeBtn.disabled = !hasClips;
  // estágio de vídeo x tela vazia
  els.emptyStage.style.display = hasClips ? 'none' : 'flex';
  els.videoStage.style.display = hasClips ? 'block' : 'none';
  showZoomControls(hasClips);
  if (hasClips) layoutStage(); // a proporção do projeto pode ter mudado
}

export function initClipPanel() {
  $('btn-undo').addEventListener('click', doUndo);
  $('btn-redo').addEventListener('click', doRedo);
  $('btn-split').addEventListener('click', splitAtPlayhead);

  $('btn-clip-split').addEventListener('click', splitAtPlayhead);
  $('btn-clip-trim-start').addEventListener('click', trimStartToPlayhead);
  $('btn-clip-trim-end').addEventListener('click', trimEndToPlayhead);
  $('btn-clip-left').addEventListener('click', () => moveSelected(-1));
  $('btn-clip-right').addEventListener('click', () => moveSelected(1));
  $('btn-clip-dup').addEventListener('click', duplicateSelected);
  $('btn-clip-del').addEventListener('click', () => deleteSelectedClip(false));
  $('btn-clip-del-ripple').addEventListener('click', () => deleteSelectedClip(true));
  $('btn-delete-clip').addEventListener('click', e => deleteSelectedClip(e.shiftKey));

  const speed = $('clip-speed');
  speed.min = MIN_SPEED; speed.max = MAX_SPEED;
  speed.addEventListener('input', () => { $('clip-speed-val').textContent = `${+speed.value}×`; });
  speed.addEventListener('change', () => changeSpeed(+speed.value));
  document.querySelectorAll('.speed-preset').forEach(b =>
    b.addEventListener('click', () => changeSpeed(+b.dataset.speed)));

  const volume = $('clip-volume');
  volume.addEventListener('input', () => {
    $('clip-volume-val').textContent = `${volume.value}%`;
    previewVolume(state.selectedClipId, volume.value / 100); // ouve na hora; o modelo só muda ao soltar
  });
  volume.addEventListener('change', () => changeVolume(volume.value / 100));
  $('btn-clip-mute').addEventListener('click', toggleSelectedMute);
  $('btn-clip-detach').addEventListener('click', detachSelectedAudio);

  $('clip-in').addEventListener('change', e => changeTrim({ in: +e.target.value }));
  $('clip-out').addEventListener('change', e => changeTrim({ out: +e.target.value }));
  $('clip-dur').addEventListener('change', e => changeDuration(+e.target.value));
}
