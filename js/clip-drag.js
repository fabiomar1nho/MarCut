// Arrastar clipes: mover (inclusive entre faixas), alças de corte, snap e histórico.
import { state, els } from './state.js';
import * as P from './project.js';
import { record } from './history.js';
import { refreshAll, refreshSelection, selectClip } from './editor.js';
import { seek, pause } from './engine.js';
import { updateTimecode } from './clock.js';

const SNAP_PX = 8;   // distância de imã
const MOVE_PX = 4;   // movimento mínimo para virar arrasto (senão é clique)

let snapTime = null;
export const getSnapTime = () => snapTime;

const xToTime = clientX => (clientX - els.tlInner.getBoundingClientRect().left) / state.pps;

function showSnap() {
  els.tlSnap.style.display = snapTime === null ? 'none' : 'block';
  if (snapTime !== null) els.tlSnap.style.left = `${snapTime * state.pps}px`;
}

function snapPoints(excludeId) {
  const pts = [0, state.time];
  for (const c of state.clips) if (c.id !== excludeId) pts.push(c.tStart, P.clipEnd(c));
  return pts;
}

function nearest(t, pts) {
  const th = SNAP_PX / state.pps;
  let best = null, bd = th;
  for (const p of pts) { const d = Math.abs(p - t); if (d < bd) { bd = d; best = p; } }
  return best;
}

// Linha (faixa) sob o ponteiro, se for compatível com o tipo do clipe.
function trackUnder(clientY, kind) {
  for (const row of els.tlRows.children) {
    const id = row.dataset.track;
    if (!id) continue;
    const r = row.getBoundingClientRect();
    if (clientY >= r.top && clientY <= r.bottom && P.getTrack(id)?.kind === kind) return id;
  }
  return null;
}

// mode: 'move' | 'trimL' | 'trimR'
export function beginClipDrag(e, clipId, mode) {
  if (state.exporting || (e.pointerType === 'mouse' && e.button !== 0)) return;
  const c = P.getClip(clipId);
  if (!c) return;
  e.preventDefault();
  selectClip(clipId, { quiet: true });
  document.querySelectorAll('.tl-clip').forEach(el => el.classList.toggle('selected', el.dataset.id === clipId));

  const startX = e.clientX, startY = e.clientY;
  const orig = { tStart: c.tStart, in: c.in, track: c.track };
  const len0 = P.clipLen(c);
  const kind = P.getTrack(c.track).kind;
  const m = P.getMedia(c.mediaId);
  const pts = snapPoints(clipId);
  let moved = false, recorded = false;

  const el = () => els.tlRows.querySelector(`.tl-clip[data-id="${clipId}"]`);
  const paint = () => {
    const node = el();
    if (!node) return;
    node.style.left = `${c.tStart * state.pps}px`;
    node.style.width = `${Math.max(6, P.clipLen(c) * state.pps)}px`;
    const row = els.tlRows.querySelector(`.tl-row[data-track="${c.track}"]`);
    if (row && node.parentElement !== row) row.appendChild(node);
  };
  // Só grava no histórico quando algo realmente mudar (snapshot ANTES da alteração).
  const commit = next => {
    const changed = next.tStart !== c.tStart || next.in !== c.in || next.out !== c.out || next.track !== c.track;
    if (!changed) return;
    if (!recorded) { record(); recorded = true; }
    Object.assign(c, next);
  };

  const onMove = ev => {
    if (!moved) {
      if (Math.hypot(ev.clientX - startX, ev.clientY - startY) < MOVE_PX) return;
      moved = true;
      pause();
    }
    const dt = (ev.clientX - startX) / state.pps;
    snapTime = null;

    if (mode === 'move') {
      let start = orig.tStart + dt;
      const sl = nearest(start, pts), sr = nearest(start + len0, pts);
      if (sl !== null && (sr === null || Math.abs(sl - start) <= Math.abs(sr - start - len0))) { start = sl; snapTime = sl; }
      else if (sr !== null) { start = sr - len0; snapTime = sr; }
      start = Math.max(0, start);
      const track = trackUnder(ev.clientY, kind) || c.track;
      const free = P.findFreeStart(track, start, len0, clipId);
      if (free !== null) commit({ tStart: free, in: c.in, out: c.out, track });
    } else if (mode === 'trimL') {
      const { prevEnd } = P.neighbors(c);
      let ns = orig.tStart + dt;
      const s = nearest(ns, pts);
      if (s !== null) { ns = s; snapTime = s; }
      const lo = Math.max(prevEnd, orig.tStart - orig.in / c.speed);
      const hi = orig.tStart + len0 - P.MIN_LEN;
      ns = P.clamp(ns, lo, hi);
      commit({ tStart: ns, in: orig.in + (ns - orig.tStart) * c.speed, out: c.out, track: c.track });
    } else {
      const { nextStart } = P.neighbors(c);
      let ne = orig.tStart + len0 + dt;
      const s = nearest(ne, pts);
      if (s !== null) { ne = s; snapTime = s; }
      const hi = Math.min(nextStart, orig.tStart + (m.duration - orig.in) / c.speed);
      ne = P.clamp(ne, orig.tStart + P.MIN_LEN, hi);
      commit({ tStart: c.tStart, in: c.in, out: orig.in + (ne - orig.tStart) * c.speed, track: c.track });
    }
    P.relayout();
    paint();
    showSnap();
    updateTimecode();
  };

  const onUp = ev => {
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
    window.removeEventListener('pointercancel', onUp);
    snapTime = null;
    showSnap();
    if (moved) refreshAll();
    else {
      refreshSelection();
      if (ev.type === 'pointerup') seek(xToTime(ev.clientX)); // clique simples: seleciona e posiciona
    }
  };

  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
  window.addEventListener('pointercancel', onUp);
}
