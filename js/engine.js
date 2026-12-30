// Motor de reprodução. O relógio MESTRE é state.time (avança com performance.now).
// O <video> (camada visível de maior prioridade) e um <audio> por faixa de áudio são
// seguidores: o motor os mantém no ponto certo e corrige deriva.
import { state, els } from './state.js';
import { getMedia, getClip, getTrack, sourceTime, clipEnd, EPS } from './project.js';
import { createGraph, getGraph, registerElement, setGain } from './audio-graph.js';

const listeners = new Set();
export const onTime = fn => { listeners.add(fn); };
const emit = () => listeners.forEach(fn => fn());

const DRIFT_PLAY = 0.15;   // tolerância durante a reprodução (s)
const DRIFT_PAUSED = 0.03; // tolerância parado (s)

let raf = 0;
let last = 0;
let token = 0;
let loadTok = 0;
const V = { mediaId: null, loading: null };
const A = new Map(); // trackId -> { el, mediaId }

function setPlayingUI(on) {
  els.playIcon.innerHTML = on
    ? '<rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/>'
    : '<polygon points="6 4 20 12 6 20 6 4"/>';
  els.playBtn.setAttribute('aria-label', on ? 'Pausar' : 'Reproduzir');
}

// ---------- Vídeo ----------
function activeVideoClip(T) {
  const vids = state.tracks.filter(t => t.kind === 'video' && !t.hidden);
  const find = inclusive => {
    for (const t of vids) {
      const c = state.clips.find(c => c.track === t.id && T >= c.tStart - EPS &&
        (inclusive ? T <= clipEnd(c) + EPS : T < clipEnd(c) - EPS));
      if (c) return c;
    }
    return null;
  };
  return find(false) || (T >= state.duration - 1e-3 ? find(true) : null);
}

async function loadVideoMedia(mediaId) {
  const m = getMedia(mediaId);
  if (!m) return;
  const v = els.video;
  V.loading = mediaId;
  const my = ++loadTok;
  await new Promise(res => {
    const done = () => { v.removeEventListener('loadedmetadata', done); v.removeEventListener('error', done); res(); };
    v.addEventListener('loadedmetadata', done);
    v.addEventListener('error', done);
    v.src = m.url;
  });
  if (my !== loadTok) return; // uma carga mais nova assumiu
  V.loading = null;
  V.mediaId = mediaId;
  syncVideo();
  emit();
}

function syncVideo() {
  const v = els.video;
  const c = activeVideoClip(state.time);
  state.activeClipId = c ? c.id : null;
  if (!c) {
    v.style.visibility = 'hidden';
    if (!v.paused) v.pause();
    return;
  }
  v.style.visibility = 'visible';
  setGain(v, (getTrack(c.track)?.muted || c.mute) ? 0 : (c.volume ?? 1));
  if (V.mediaId !== c.mediaId) {
    if (V.loading !== c.mediaId) loadVideoMedia(c.mediaId);
    return;
  }
  v.playbackRate = c.speed;
  const ts = sourceTime(c, state.time);
  const tol = state.playing ? DRIFT_PLAY : DRIFT_PAUSED;
  if (!v.seeking && Math.abs(v.currentTime - ts) > tol) v.currentTime = ts;
  if (state.playing) { if (v.paused && !v.ended && !v.seeking) v.play().catch(() => {}); }
  else if (!v.paused) v.pause();
}

// ---------- Áudio (um <audio> por faixa) ----------
function audioFor(trackId) {
  let a = A.get(trackId);
  if (!a) {
    const el = new Audio();
    el.preload = 'auto';
    a = { el, mediaId: null };
    A.set(trackId, a);
    if (getGraph()) registerElement(el);
  }
  return a;
}

export const getAudioElements = () => [...A.values()].map(a => a.el);

function syncAudio() {
  const T = state.time;
  for (const [id, a] of A) { // limpa elementos de faixas removidas
    if (!getTrack(id)) { a.el.pause(); a.el.removeAttribute('src'); A.delete(id); }
  }
  for (const t of state.tracks) {
    if (t.kind !== 'audio') continue;
    const a = audioFor(t.id);
    const c = t.muted ? null : state.clips.find(c => c.track === t.id && T >= c.tStart - EPS && T < clipEnd(c) - EPS);
    if (!c) { if (!a.el.paused) a.el.pause(); continue; }
    if (a.mediaId !== c.mediaId) {
      a.mediaId = c.mediaId;
      a.el.src = getMedia(c.mediaId)?.url || '';
    }
    a.el.playbackRate = c.speed;
    setGain(a.el, c.mute ? 0 : (c.volume ?? 1));
    if (a.el.readyState >= 1) {
      const ts = sourceTime(c, T);
      const tol = state.playing ? DRIFT_PLAY : DRIFT_PAUSED;
      if (!a.el.seeking && Math.abs(a.el.currentTime - ts) > tol) a.el.currentTime = ts;
    }
    if (state.playing) { if (a.el.paused && !a.el.ended && a.el.readyState >= 2) a.el.play().catch(() => {}); }
    else if (!a.el.paused) a.el.pause();
  }
}

const syncAll = () => { syncVideo(); syncAudio(); };

// Reaplica ganhos/posições sem interromper a reprodução (ex.: após mudar o volume).
export function resync() { syncAll(); emit(); }

// Cria o grafo de áudio (precisa de gesto do usuário) e liga <video> e <audio>s a ele.
export function initGraph() {
  const g = createGraph();
  if (!g) return null;
  registerElement(els.video);
  getAudioElements().forEach(registerElement);
  return g;
}

// Pré-visualiza o volume enquanto o slider se move (sem alterar o modelo).
export function previewVolume(clipId, v) {
  const c = getClip(clipId);
  if (!c) return;
  const val = c.mute ? 0 : v;
  if (getTrack(c.track)?.kind === 'video') { if (state.activeClipId === c.id) setGain(els.video, val); }
  else { const a = A.get(c.track); if (a) setGain(a.el, val); }
}

// Quando o vídeo termina um seek (parado), reconfirma a posição e atualiza a tela.
els.video.addEventListener('seeked', () => { if (!state.playing) { syncVideo(); emit(); } });

// ---------- Controle ----------
export function pause() {
  if (raf) { cancelAnimationFrame(raf); raf = 0; }
  state.playing = false;
  els.video.pause();
  A.forEach(a => a.el.pause());
  setPlayingUI(false);
}

async function settle(my) {
  const t0 = performance.now();
  while (my === token && performance.now() - t0 < 2500) {
    const c = getClip(state.activeClipId);
    const v = els.video;
    if (!c) return;
    if (V.mediaId === c.mediaId && !v.seeking && v.readyState >= 2 &&
        Math.abs(v.currentTime - sourceTime(c, state.time)) < 0.1) return;
    await new Promise(r => setTimeout(r, 25));
    if (my === token && !state.playing) syncVideo();
  }
}

// Posiciona o playhead (pausa a reprodução) e espera o quadro ficar pronto.
export async function seek(T) {
  pause();
  const my = ++token;
  state.time = Math.min(Math.max(+T || 0, 0), state.duration);
  syncAll();
  emit();
  await settle(my);
  if (my === token) emit();
}

export const reload = () => seek(state.time);

function stopAtEnd() {
  state.time = state.duration;
  pause();
  syncAll();
  emit();
}

function tick(now) {
  raf = 0;
  if (!state.playing) return;
  const dt = Math.min(0.25, (now - last) / 1000);
  last = now;
  state.time += dt;
  if (state.time >= state.duration) { stopAtEnd(); return; }
  syncAll();
  emit();
  raf = requestAnimationFrame(tick);
}

export async function play() {
  if (state.playing || !state.clips.length || state.duration <= 0) return;
  if (state.time >= state.duration - 0.02) await seek(0);
  const g = initGraph();
  if (g) await g.ctx.resume().catch(() => {});
  token++;
  state.playing = true;
  setPlayingUI(true);
  last = performance.now();
  syncAll();
  raf = requestAnimationFrame(tick);
}

export const togglePlay = () => (state.playing ? pause() : play());
