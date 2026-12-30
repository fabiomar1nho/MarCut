// Modelo do projeto: mídias, faixas, clipes e operações de edição (sem DOM).
// Clipes têm posição livre (tStart) em uma faixa; clipes da mesma faixa nunca se sobrepõem.
import { state } from './state.js';
import { record } from './history.js';

export const MIN_SPEED = 0.25;
export const MAX_SPEED = 4;
export const MIN_LEN = 0.1;   // duração mínima de um clipe na timeline (s)
export const MAX_TRACKS = 4;  // por tipo
export const EPS = 1e-6;

let seq = 0;
const nid = p => `${p}-${Date.now().toString(36)}-${++seq}`;
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

// ---------- Consultas ----------
export const clipLen = c => (c.out - c.in) / c.speed;
export const clipEnd = c => c.tStart + clipLen(c);
export const getMedia = id => state.media.find(m => m.id === id);
export const getClip = id => state.clips.find(c => c.id === id);
export const getTrack = id => state.tracks.find(t => t.id === id);
export const trackIndex = id => state.tracks.findIndex(t => t.id === id);
export const tracksOf = kind => state.tracks.filter(t => t.kind === kind);
export const trackClips = id => state.clips.filter(c => c.track === id).sort((a, b) => a.tStart - b.tStart);
export const sourceTime = (c, T) => clamp(c.in + (T - c.tStart) * c.speed, c.in, c.out);
export const timelineTime = (c, ts) => c.tStart + (ts - c.in) / c.speed;

export function relayout() {
  state.duration = state.clips.reduce((m, c) => Math.max(m, clipEnd(c)), 0);
}

// Clipes que contêm T, da faixa de maior prioridade para a menor.
export function clipsAt(T) {
  return state.clips
    .filter(c => T >= c.tStart - EPS && T < clipEnd(c) - EPS)
    .sort((a, b) => trackIndex(a.track) - trackIndex(b.track));
}

// Clipe "de cima" em T; no fim exato da timeline devolve o último clipe.
export function topClipAt(T) {
  const hit = clipsAt(T)[0];
  if (hit) return hit;
  if (state.duration > 0 && T >= state.duration - 1e-3) {
    return state.clips
      .filter(c => clipEnd(c) >= state.duration - 1e-3)
      .sort((a, b) => trackIndex(a.track) - trackIndex(b.track))[0] || null;
  }
  return null;
}

// Vizinhos na mesma faixa: onde termina o anterior e onde começa o próximo.
export function neighbors(c) {
  let prevEnd = 0, nextStart = Infinity;
  for (const o of state.clips) {
    if (o === c || o.track !== c.track) continue;
    if (clipEnd(o) <= c.tStart + EPS) prevEnd = Math.max(prevEnd, clipEnd(o));
    else if (o.tStart >= clipEnd(c) - EPS) nextStart = Math.min(nextStart, o.tStart);
  }
  return { prevEnd, nextStart };
}

// Posição livre mais próxima de `desired` onde um clipe de duração `len` cabe na faixa.
export function findFreeStart(trackId, desired, len, ignoreId) {
  const others = trackClips(trackId).filter(o => o.id !== ignoreId);
  const gaps = [];
  let cur = 0;
  for (const o of others) {
    if (o.tStart - cur >= len - EPS) gaps.push([cur, o.tStart]);
    cur = Math.max(cur, clipEnd(o));
  }
  gaps.push([cur, Infinity]);
  let best = null, bd = Infinity;
  for (const [g0, g1] of gaps) {
    const s = clamp(desired, g0, g1 - len);
    const d = Math.abs(s - desired);
    if (d < bd) { bd = d; best = s; }
  }
  return best;
}

// Desloca os clipes da faixa que começam em/ após `fromT` (ripple local).
function shiftAfter(trackId, fromT, delta, exceptId) {
  if (!delta) return;
  for (const o of state.clips) {
    if (o.track === trackId && o.id !== exceptId && o.tStart >= fromT - EPS) o.tStart = Math.max(0, o.tStart + delta);
  }
}

// ---------- Mídia ----------
export function registerMedia(info) {
  info.id = nid('media');
  state.media.push(info);
  return info;
}

// ---------- Faixas ----------
function makeTrack(kind) {
  const letter = kind === 'video' ? 'V' : 'A';
  let n = 1;
  while (state.tracks.some(t => t.id === letter + n)) n++;
  const t = kind === 'video'
    ? { id: letter + n, kind, hidden: false, muted: false }
    : { id: letter + n, kind, muted: false };
  if (kind === 'video') state.tracks.unshift(t); else state.tracks.push(t);
  return t;
}

export function addTrack(kind) {
  if (tracksOf(kind).length >= MAX_TRACKS) return null;
  record();
  return makeTrack(kind);
}

export function removeTrack(id) {
  const t = getTrack(id);
  if (!t || state.clips.some(c => c.track === id) || tracksOf(t.kind).length <= 1) return false;
  record();
  state.tracks = state.tracks.filter(x => x.id !== id);
  return true;
}

export function toggleTrack(id, prop) {
  const t = getTrack(id);
  if (!t || !(prop in t)) return false;
  record();
  t[prop] = !t[prop];
  return true;
}

// ---------- Clipes ----------
// asKind: 'video' (padrão p/ mídia com imagem) ou 'audio' (usa só o som da mídia).
export function appendClip(mediaId, asKind = null) {
  const m = getMedia(mediaId);
  const kind = asKind || (m.width ? 'video' : 'audio');
  if (kind === 'video' && !m.width) return null;
  const track = kind === 'video' ? tracksOf('video').at(-1) : tracksOf('audio')[0];
  const start = trackClips(track.id).reduce((mx, c) => Math.max(mx, clipEnd(c)), 0);
  record();
  const c = { id: nid('clip'), mediaId, track: track.id, in: 0, out: m.duration, speed: 1, volume: 1, mute: false, tStart: start };
  state.clips.push(c);
  relayout();
  return c;
}

// Divide o clipe selecionado (se o playhead estiver nele) ou o clipe de cima em T.
export function splitAt(T, preferId = null) {
  const sel = preferId && getClip(preferId);
  const c = sel && T > sel.tStart && T < clipEnd(sel) ? sel : clipsAt(T)[0];
  if (!c) return null;
  const local = T - c.tStart;
  if (local < MIN_LEN || clipLen(c) - local < MIN_LEN) return null;
  record();
  const ts = sourceTime(c, T);
  const right = { ...c, id: nid('clip'), in: ts, tStart: T };
  c.out = ts;
  state.clips.push(right);
  relayout();
  return right;
}

export function removeClip(id, { ripple = false } = {}) {
  const i = state.clips.findIndex(c => c.id === id);
  if (i < 0) return false;
  const c = state.clips[i];
  record();
  const len = clipLen(c), end = clipEnd(c);
  state.clips.splice(i, 1);
  if (ripple) shiftAfter(c.track, end, -len);
  relayout();
  return true;
}

// Alterações pelo painel (velocidade/duração/corte numérico) empurram os clipes seguintes da faixa.
function applyWithRipple(c, mutate) {
  const oldEnd = clipEnd(c), oldLen = clipLen(c);
  mutate();
  shiftAfter(c.track, oldEnd, clipLen(c) - oldLen, c.id);
  relayout();
}

export function setSpeed(id, v) {
  const c = getClip(id);
  if (!c) return false;
  v = clamp(+v || 1, MIN_SPEED, MAX_SPEED);
  if (Math.abs(v - c.speed) < 1e-6) return false;
  record();
  applyWithRipple(c, () => { c.speed = v; });
  return true;
}

// Ajusta a duração na timeline alterando a velocidade.
export function setDuration(id, d) {
  const c = getClip(id);
  if (!c || !(d > 0)) return false;
  return setSpeed(id, (c.out - c.in) / d);
}

export function setTrim(id, { in: a, out: b }) {
  const c = getClip(id);
  if (!c) return false;
  const m = getMedia(c.mediaId);
  const ni = clamp(a ?? c.in, 0, m.duration);
  const no = clamp(b ?? c.out, 0, m.duration);
  if (no - ni < MIN_LEN * c.speed) return false;
  if (ni === c.in && no === c.out) return false;
  record();
  applyWithRipple(c, () => { c.in = ni; c.out = no; });
  return true;
}

// Corta no playhead mantendo o que sobra no mesmo lugar da timeline (sem ripple).
export function trimStartTo(id, T) {
  const c = getClip(id);
  if (!c || clipEnd(c) - T < MIN_LEN || T - c.tStart < EPS) return false;
  record();
  c.in = sourceTime(c, T);
  c.tStart = T;
  relayout();
  return true;
}

export function trimEndTo(id, T) {
  const c = getClip(id);
  if (!c || T - c.tStart < MIN_LEN || clipEnd(c) - T < EPS) return false;
  record();
  c.out = sourceTime(c, T);
  relayout();
  return true;
}

// Troca a ordem com o vizinho da mesma faixa (preserva o espaço entre eles).
export function moveClip(id, dir) {
  const c = getClip(id);
  if (!c) return false;
  const list = trackClips(c.track);
  const i = list.indexOf(c), j = i + dir;
  if (j < 0 || j >= list.length) return false;
  record();
  const L = list[Math.min(i, j)], R = list[Math.max(i, j)];
  const gap = R.tStart - clipEnd(L);
  const base = L.tStart;
  R.tStart = base;
  L.tStart = base + clipLen(R) + gap;
  relayout();
  return true;
}

export function duplicateClip(id) {
  const c = getClip(id);
  if (!c) return null;
  record();
  const len = clipLen(c);
  shiftAfter(c.track, clipEnd(c), len);
  const copy = { ...c, id: nid('clip'), tStart: clipEnd(c) };
  state.clips.push(copy);
  relayout();
  return copy;
}

// ---------- Áudio do clipe ----------
export const MAX_VOLUME = 2;

export function setVolume(id, v) {
  const c = getClip(id);
  if (!c) return false;
  v = clamp(+v, 0, MAX_VOLUME);
  if (!Number.isFinite(v) || Math.abs(v - (c.volume ?? 1)) < 1e-4) return false;
  record();
  c.volume = v;
  return true;
}

export function toggleClipMute(id) {
  const c = getClip(id);
  if (!c) return false;
  record();
  c.mute = !c.mute;
  return true;
}

// Cria um clipe de áudio com o som do vídeo (mesmo trecho, velocidade e volume)
// e silencia o áudio embutido do clipe de vídeo. Devolve o novo clipe ou null.
export function detachAudio(id) {
  const c = getClip(id);
  if (!c || getTrack(c.track)?.kind !== 'video') return null;
  const len = clipLen(c);
  let target = tracksOf('audio').find(t => {
    const f = findFreeStart(t.id, c.tStart, len, null);
    return f !== null && Math.abs(f - c.tStart) < EPS;
  });
  if (!target && tracksOf('audio').length >= MAX_TRACKS) return null;
  record();
  if (!target) target = makeTrack('audio');
  const a = { ...c, id: nid('clip'), track: target.id, mute: false };
  c.mute = true;
  state.clips.push(a);
  relayout();
  return a;
}

// Primeira mídia com imagem usada numa faixa de vídeo: define a proporção do projeto
// (palco do preview e arquivo exportado). Sem vídeo, o projeto é 16:9.
export function referenceVideoMedia() {
  for (const c of state.clips) {
    const m = getMedia(c.mediaId);
    if (m?.width && getTrack(c.track)?.kind === 'video') return m;
  }
  return null;
}
