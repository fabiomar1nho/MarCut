// Importação de mídia e controles de reprodução (sobre o engine).
import { state, els } from './state.js';
import { applySubtitleStyle, updateActiveSubtitle } from './subtitles.js';
import { updateTimecode } from './clock.js';
import { registerMedia, appendClip } from './project.js';
import { seek, togglePlay as engineToggle, onTime } from './engine.js';
import { refreshAll } from './editor.js';
import { notify } from './ui.js';
import { fitTimeline } from './timeline.js';

const MEDIA_EXT = /\.(mp4|m4v|mov|webm|mkv|avi|ogv|mp3|wav|m4a|aac|ogg|flac)$/i;
const isMedia = f => f && (f.type.startsWith('video/') || f.type.startsWith('audio/') || MEDIA_EXT.test(f.name));
const hasFiles = e => e.dataTransfer && [...(e.dataTransfer.types || [])].includes('Files');

// Lê metadados em um <video> temporário (corrige duração Infinity de WebM gravado).
function probeMedia(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const v = document.createElement('video');
    v.preload = 'metadata';
    v.muted = true;
    const finish = duration => {
      if (!Number.isFinite(duration) || duration <= 0) {
        URL.revokeObjectURL(url);
        reject(new Error(`Não foi possível determinar a duração de "${file.name}".`));
        return;
      }
      resolve({ name: file.name, file, url, size: file.size, duration, width: v.videoWidth, height: v.videoHeight });
    };
    v.onloadedmetadata = () => {
      if (v.duration === Infinity) {
        v.ontimeupdate = () => { v.ontimeupdate = null; finish(v.duration); };
        v.currentTime = 1e101;
      } else finish(v.duration);
    };
    v.onerror = () => { URL.revokeObjectURL(url); reject(new Error(`"${file.name}" não pôde ser lido (formato sem suporte).`)); };
    v.src = url;
  });
}

function showMediaInfo(m) {
  document.getElementById('project-name').textContent = state.media.length > 1 ? 'Projeto' : m.name;
  document.getElementById('media-info').style.display = 'flex';
  document.getElementById('media-filename').textContent = m.name;
  document.getElementById('media-size').textContent = `${(m.size / (1024 * 1024)).toFixed(1)} MB`;
  const mm = Math.floor(m.duration / 60), ss = Math.floor(m.duration % 60);
  document.getElementById('media-duration').textContent = `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
  document.getElementById('media-res').textContent = m.width ? `${m.width}×${m.height}` : 'Áudio';
}

export async function importFiles(files) {
  if (state.exporting) return;
  const list = [...files].filter(isMedia);
  if (!list.length) { notify('Formato não suportado. Envie um vídeo ou áudio.'); return; }
  let first = !state.clips.length;
  for (const file of list) {
    try {
      const m = registerMedia(await probeMedia(file));
      const c = appendClip(m.id);
      if (!c) continue;
      state.selectedClipId = c.id;
      state.selectionKind = 'clip';
      showMediaInfo(m);
    } catch (err) {
      notify(err.message);
    }
  }
  applySubtitleStyle();
  await refreshAll();
  if (first && state.clips.length) { fitTimeline(); await seek(0); }
}

export function togglePlay() { if (!state.exporting) engineToggle(); }

export function seekBy(delta) {
  if (state.exporting || !state.clips.length) return;
  seek(state.time + delta);
}

export function initPlayer() {
  els.fileInput.multiple = true;
  els.fileInput.addEventListener('change', e => {
    if (e.target.files?.length) importFiles(e.target.files);
    e.target.value = '';
  });

  // Soltar arquivo em qualquer lugar da janela (evita o navegador abrir o arquivo).
  window.addEventListener('dragover', e => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    els.dropzone.classList.add('dragover');
  });
  window.addEventListener('dragleave', e => { if (!e.relatedTarget) els.dropzone.classList.remove('dragover'); });
  window.addEventListener('drop', e => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    els.dropzone.classList.remove('dragover');
    importFiles(e.dataTransfer.files);
  });

  els.playBtn.addEventListener('click', togglePlay);
  onTime(() => { updateTimecode(); updateActiveSubtitle(); });
}
