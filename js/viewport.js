// Viewport do preview: (1) encaixa o palco inteiro na área disponível, na proporção do projeto
// (equivalente a object-fit: contain); (2) zoom/pan APENAS de visualização, independente do encaixe.
import { state, els } from './state.js';
import { referenceVideoMedia } from './project.js';

export const MIN_ZOOM = 0.25;
export const MAX_ZOOM = 4;
const ZOOM_STEP = 1.25;
const PAD = 12;

let stageW = 0, stageH = 0;
const layoutListeners = [];
export const onStageLayout = fn => { layoutListeners.push(fn); };
export const getStageSize = () => ({ w: stageW, h: stageH });
export const projectAspect = () => {
  const m = referenceVideoMedia();
  return m ? m.width / m.height : 16 / 9;
};

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const $ = id => document.getElementById(id);

function clampPan() {
  const v = state.view;
  const limX = (stageW * v.zoom) / 2, limY = (stageH * v.zoom) / 2;
  v.panX = clamp(v.panX, -limX, limX);
  v.panY = clamp(v.panY, -limY, limY);
  if (v.zoom <= 1.0001) { v.panX = 0; v.panY = 0; }
}

export function applyView() {
  const v = state.view;
  clampPan();
  els.videoStage.style.transform = `translate(${v.panX}px, ${v.panY}px) scale(${v.zoom})`;
  const label = $('zoom-reset');
  label.textContent = `${Math.round(v.zoom * 100)}%`;
  label.classList.toggle('zoomed', Math.abs(v.zoom - 1) > 0.001 || v.panX !== 0 || v.panY !== 0);
  $('zoom-in').disabled = v.zoom >= MAX_ZOOM - 1e-6;
  $('zoom-out').disabled = v.zoom <= MIN_ZOOM + 1e-6;
  els.viewportWrap.classList.toggle('pannable', v.zoom > 1.0001);
  scheduleRelayout();
}

// Muda o zoom mantendo fixo o ponto da tela `anchor` (padrão: centro da área).
export function setZoom(z, anchor = null) {
  const v = state.view;
  z = clamp(z, MIN_ZOOM, MAX_ZOOM);
  const r = els.viewportWrap.getBoundingClientRect();
  const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
  const ax = (anchor?.x ?? cx) - cx, ay = (anchor?.y ?? cy) - cy;
  const f = z / v.zoom;
  v.panX = ax - f * (ax - v.panX);
  v.panY = ay - f * (ay - v.panY);
  v.zoom = z;
  applyView();
}

export const zoomIn = anchor => setZoom(state.view.zoom * ZOOM_STEP, anchor);
export const zoomOut = anchor => setZoom(state.view.zoom / ZOOM_STEP, anchor);
export function resetView() {
  state.view.zoom = 1; state.view.panX = 0; state.view.panY = 0;
  applyView();
}

// O canvas de legendas é redimensionado (com pausa) depois que o zoom estabiliza, para o texto ficar nítido.
let relayoutTimer = 0;
function scheduleRelayout() {
  clearTimeout(relayoutTimer);
  relayoutTimer = setTimeout(() => layoutListeners.forEach(fn => fn()), 120);
}

// Encaixa o palco inteiro na área (contain), na proporção do projeto.
export function layoutStage() {
  const wrap = els.viewportWrap;
  const availW = Math.max(40, wrap.clientWidth - 2 * PAD);
  const availH = Math.max(40, wrap.clientHeight - 2 * PAD);
  const ar = projectAspect();
  let w = availW, h = w / ar;
  if (h > availH) { h = availH; w = h * ar; }
  stageW = Math.round(w); stageH = Math.round(h);
  els.videoStage.style.width = `${stageW}px`;
  els.videoStage.style.height = `${stageH}px`;
  els.videoStage.style.setProperty('--stage-ar', ar);
  clampPan();
  layoutListeners.forEach(fn => fn());
}

export function showZoomControls(on) {
  $('zoom-controls').style.display = on ? 'flex' : 'none';
}

export function initViewport() {
  const wrap = els.viewportWrap;
  new ResizeObserver(() => layoutStage()).observe(wrap);

  $('zoom-in').addEventListener('click', () => zoomIn());
  $('zoom-out').addEventListener('click', () => zoomOut());
  $('zoom-reset').addEventListener('click', resetView);
  wrap.addEventListener('dblclick', e => { if (!e.target.closest('#subtitle-overlay, .zoom-controls')) resetView(); });

  // Ctrl/⌘ + roda (e pinça do trackpad) amplia em torno do cursor.
  wrap.addEventListener('wheel', e => {
    if (!(e.ctrlKey || e.metaKey) || !state.clips.length) return;
    e.preventDefault();
    setZoom(state.view.zoom * (e.deltaY < 0 ? 1.1 : 1 / 1.1), { x: e.clientX, y: e.clientY });
  }, { passive: false });

  // Arrastar para mover (com zoom > 100%) e pinça com dois dedos.
  const ptrs = new Map();
  let pinch = null;
  wrap.addEventListener('pointerdown', e => {
    if (e.target.closest('#subtitle-overlay, .zoom-controls, button, label')) return;
    if (!state.clips.length) return;
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    wrap.setPointerCapture(e.pointerId);
    if (ptrs.size === 2) {
      const [a, b] = [...ptrs.values()];
      pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), z: state.view.zoom };
    }
    if (state.view.zoom > 1.0001) wrap.classList.add('panning');
  });
  wrap.addEventListener('pointermove', e => {
    const p = ptrs.get(e.pointerId);
    if (!p) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    p.x = e.clientX; p.y = e.clientY;
    if (ptrs.size === 2 && pinch) {
      const [a, b] = [...ptrs.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      setZoom(pinch.z * (d / pinch.d), { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
    } else if (ptrs.size === 1 && state.view.zoom > 1.0001) {
      state.view.panX += dx; state.view.panY += dy;
      applyView();
    }
  });
  const end = e => { ptrs.delete(e.pointerId); if (ptrs.size < 2) pinch = null; if (!ptrs.size) wrap.classList.remove('panning'); };
  wrap.addEventListener('pointerup', end);
  wrap.addEventListener('pointercancel', end);

  applyView();
}
