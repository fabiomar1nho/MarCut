// Transcrição local com Whisper (Transformers.js): CPU/GPU com fallback, tempos por palavra
// (modelos "_timestamped") e fallback para frases com palavras estimadas.
import { state, els } from './state.js';
import { renderCues } from './cues.js';
import { newCueId, sortCues } from './cue-model.js';
import { updateActiveSubtitle } from './subtitles.js';
import { topClipAt, getMedia } from './project.js';
import { record } from './history.js';
import { refreshSelection } from './editor.js';
import { cuesFromChunks } from './whisper-cues.js';

const TRANSFORMERS_URL = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.1.2';
const MAX_MB = 700;

async function extractAudio16k(media) {
  if (media.size > MAX_MB * 1024 * 1024) {
    throw new Error(`Arquivo muito grande para extrair o áudio no navegador (limite ~${MAX_MB} MB). Extraia o áudio (MP3/WAV) e importe-o.`);
  }
  const ctx = new (window.AudioContext || window.webkitAudioContext)({ sampleRate: 16000 });
  try {
    let buf = await media.file.arrayBuffer();
    let decoded;
    try { decoded = await ctx.decodeAudioData(buf); }
    catch (_) { throw new Error('Não foi possível decodificar o áudio deste arquivo (formato ou codec sem suporte neste navegador).'); }
    buf = null; // libera memória o quanto antes
    return new Float32Array(decoded.getChannelData(0));
  } finally {
    ctx.close().catch(() => {});
  }
}

export function initWhisper() {
  const $ = id => document.getElementById(id);
  const status = (msg, pct) => {
    els.progressStatus.textContent = msg;
    if (pct != null) { els.progressPct.textContent = `${pct}%`; els.progressFill.style.width = `${pct}%`; }
  };

  els.transcribeBtn.addEventListener('click', async () => {
    // Transcreve a mídia do clipe sob o playhead (ou a primeira do projeto).
    const media = getMedia(topClipAt(state.time)?.mediaId) || state.media[0];
    if (!media) return;
    els.transcribeBtn.disabled = true;
    els.progressBox.style.display = 'flex';
    status('Carregando Transformers.js...', 5);

    try {
      const { pipeline, env } = await import(TRANSFORMERS_URL);
      env.allowLocalModels = false;

      const baseModel = $('whisper-model').value;
      const lang = $('whisper-lang').value;
      const selectedDevice = $('whisper-device').value;
      const wantWords = $('whisper-words').checked;

      const loadOn = (model, device) => pipeline('automatic-speech-recognition', model, {
        device,
        progress_callback: p => {
          if (p.status === 'progress' && p.total) {
            const pct = Math.round((p.loaded / p.total) * 100);
            status(`Baixando modelo (${device})...`, pct);
          }
        }
      });

      // Escolhe CPU/GPU (com fallback automático) e carrega o modelo.
      const load = async model => {
        if (selectedDevice !== 'auto') return { transcriber: await loadOn(model, selectedDevice), device: selectedDevice };
        try {
          if (!('gpu' in navigator)) throw new Error('WebGPU indisponível no navegador');
          if (!(await navigator.gpu.requestAdapter())) throw new Error('Adaptador GPU não encontrado');
          return { transcriber: await loadOn(model, 'webgpu'), device: 'webgpu' };
        } catch (gpuErr) {
          console.warn('WebGPU falhou, usando CPU (WASM):', gpuErr);
          status('GPU indisponível — usando CPU (WASM)...');
          return { transcriber: await loadOn(model, 'wasm'), device: 'wasm' };
        }
      };

      status('Extraindo áudio 16kHz...');
      const audio = await extractAudio16k(media);
      const opts = { language: lang, task: 'transcribe', chunk_length_s: 30, stride_length_s: 5 };

      let chunks = null, precise = false, device = '';
      if (wantWords) {
        try {
          status('Carregando modelo com tempos por palavra...');
          const L = await load(`${baseModel}_timestamped`);
          device = L.device;
          status(`Transcrevendo palavra por palavra em ${device}...`);
          const r = await L.transcriber(audio, { ...opts, return_timestamps: 'word' });
          chunks = r.chunks || [];
          precise = chunks.some(c => c.timestamp?.[0] != null);
          if (!precise) chunks = null;
        } catch (err) {
          console.warn('Tempos por palavra indisponíveis, usando frases:', err);
          status('Tempos por palavra indisponíveis neste modelo: estimando a partir das frases...');
        }
      }
      if (!chunks) {
        const L = await load(baseModel);
        device = L.device;
        status(`Transcrevendo em ${device}...`);
        const r = await L.transcriber(audio, { ...opts, return_timestamps: true });
        chunks = r.chunks || [];
        precise = false;
      }

      const fresh = cuesFromChunks(chunks, { precise, mediaId: media.id, duration: media.duration, newId: newCueId });
      record(); // permite desfazer a transcrição
      // substitui só as legendas desta mídia; as das outras mídias permanecem
      state.cues = state.cues.filter(c => c.mediaId !== media.id).concat(fresh);
      sortCues();
      state.selectedCueId = null;
      status(`Concluído em ${device}! (${fresh.length} trechos, tempos por palavra: ${precise ? 'Whisper' : 'estimados'})`, 100);
      renderCues();
      updateActiveSubtitle();
      refreshSelection();
      document.querySelector('.tab-btn[data-tab="captions"]')?.click();
    } catch (err) {
      const offlineHint = navigator.onLine ? '' : ' Você está offline: a primeira transcrição precisa de internet para baixar o modelo (depois ele fica salvo no navegador).';
      status(`Erro: ${err.message || 'Falha ao transcrever'}${offlineHint}`);
    } finally {
      els.transcribeBtn.disabled = false;
    }
  });
}
