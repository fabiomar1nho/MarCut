// Legendas no preview: desenho em canvas (mesmo renderizador da exportação), arraste com snap,
// inspector de estilo, galeria de estilos com miniaturas e ajuste de sincronização.
import { state, els } from './state.js';
import { getSubtitleAt } from './cue-model.js';
import { renderSubtitle } from './subtitle-renderer.js';
import { STYLE_TEMPLATES, getTemplate, applyTemplateTo } from './subtitle-styles.js';
import { record } from './history.js';
import { notify } from './ui.js';
import { onStageLayout, getStageSize } from './viewport.js';
import { renderTimeline } from './timeline.js';

const $ = id => document.getElementById(id);

// ---------------- Legenda de exemplo (miniaturas e botão "Mostrar legenda de exemplo") ----------------
const SAMPLE_TEXT = ['Suas', 'legendas', 'ficam', 'assim', 'no vídeo'];
const sampleWords = () => SAMPLE_TEXT.map((t, i) => ({ t, s: i * 0.5, e: (i + 1) * 0.5 }));
const SAMPLE_LEN = 3.0;

// ---------------- Desenho no preview ----------------
const ctx2d = els.subCanvas.getContext('2d');
let raf = 0;

export function resizeSubCanvas() {
  const { w, h } = getStageSize();
  if (!w) return;
  const boost = Math.min(Math.max(1, state.view.zoom), 3); // mais pixels ao ampliar: texto nítido
  const sc = Math.min((window.devicePixelRatio || 1) * boost, 4096 / Math.max(w, h));
  const cw = Math.round(w * sc), ch = Math.round(h * sc);
  if (els.subCanvas.width !== cw || els.subCanvas.height !== ch) { els.subCanvas.width = cw; els.subCanvas.height = ch; }
  scheduleRender();
}

function scheduleRender() {
  if (!raf) raf = requestAnimationFrame(renderPreview);
}

function renderPreview() {
  raf = 0;
  const c = els.subCanvas;
  ctx2d.clearRect(0, 0, c.width, c.height);
  let sub = getSubtitleAt(state.time);
  let isSample = false;
  if (!sub && state.showSample) {
    isSample = true;
    sub = { words: sampleWords(), tm: ((performance.now() / 1000) % SAMPLE_LEN), start: 0 };
  }
  if (!sub || !c.width) { els.overlay.style.display = 'none'; delete c.dataset.word; return; }
  const info = renderSubtitle(ctx2d, c.width, c.height, sub, state.style);
  if (!info) { els.overlay.style.display = 'none'; delete c.dataset.word; return; }
  c.dataset.word = info.currentWord; // palavra em destaque (útil para depurar a sincronia)
  const b = info.bounds, ov = els.overlay.style;
  ov.display = 'block';
  ov.left = `${(b.x / c.width) * 100}%`;
  ov.top = `${(b.y / c.height) * 100}%`;
  ov.width = `${(b.w / c.width) * 100}%`;
  ov.height = `${(b.h / c.height) * 100}%`;
  if (isSample) scheduleRender(); // anima o exemplo em laço
}

// Chamado a cada quadro do player e após edições.
export function updateActiveSubtitle() { scheduleRender(); }

// ---------------- Fontes ----------------
function ensureFont() {
  const s = state.style;
  Promise.all([700, 400].map(w => document.fonts.load(`${w} 32px '${s.fontFamily}'`)))
    .then(() => { scheduleRender(); renderGallery(); }).catch(() => {});
}

// ---------------- Controles do inspector ----------------
const RANGES = [
  ['ctrl-size', 'fontSize', v => `${v}px`],
  ['ctrl-letter-spacing', 'letterSpacing', v => `${v}px`],
  ['ctrl-word-spacing', 'wordSpacing', v => `${v}px`],
  ['ctrl-line-height', 'lineHeight', v => v],
  ['ctrl-bg-opacity', 'bgOpacity', v => `${v}%`],
  ['ctrl-outline', 'outline', v => `${v}px`],
  ['ctrl-shadow', 'shadow', v => v],
  ['ctrl-anim-speed', 'animSpeed', v => `${v} ms`],
  ['ctrl-anim-intensity', 'animIntensity', v => `${v}%`],
  ['ctrl-max-words', 'maxWords', v => (+v === 0 ? 'Todas' : v)],
  ['ctrl-pos-x', 'posX', v => `${Math.round(v)}%`],
  ['ctrl-pos-y', 'posY', v => `${Math.round(v)}%`]
];
const COLORS = [['ctrl-color', 'color'], ['ctrl-bg-color', 'bgColor'], ['ctrl-hl-color', 'highlightColor'],
  ['ctrl-hl-text-color', 'highlightTextColor'], ['ctrl-outline-color', 'outlineColor']];
const SELECTS = [['ctrl-font', 'fontFamily'], ['ctrl-mode', 'mode'], ['ctrl-anim', 'animation'], ['ctrl-hl-mode', 'highlightMode']];

const fmtOffset = v => `${v > 0 ? '+' : ''}${(+v).toFixed(2).replace('.', ',')} s`;

// Reflete state.style nos controles (após aplicar estilo, desfazer ou arrastar).
export function syncStyleControls() {
  const s = state.style;
  RANGES.forEach(([id, key, fmt]) => {
    const el = $(id);
    el.value = s[key];
    $(`val-${id.slice(5)}`).textContent = fmt(s[key]);
  });
  COLORS.forEach(([id, key]) => { $(id).value = s[key]; });
  SELECTS.forEach(([id, key]) => { $(id).value = s[key]; });
  $('btn-bold').classList.toggle('active', s.bold);
  $('btn-upper').classList.toggle('active', s.uppercase);
  document.querySelectorAll('#align-h-group .seg-btn').forEach(b => b.classList.toggle('active', b.dataset.align === s.align));
  document.querySelectorAll('#align-v-group .seg-btn').forEach(b => b.classList.toggle('active', b.dataset.valign === s.vAlign));
  $('row-hl-text-color').style.display = s.highlightMode === 'box' ? '' : 'none';
  $('ctrl-sub-offset').value = state.subOffset;
  $('val-sub-offset').textContent = fmtOffset(state.subOffset);
  $('pos-badge').textContent = `${Math.round(s.posX)}% / ${Math.round(s.posY)}%`;
  document.querySelectorAll('.style-card').forEach(c => c.classList.toggle('active', c.dataset.style === s.template));
}

// Compatível com o resto do app: reaplica o estilo atual.
export function applySubtitleStyle() {
  syncStyleControls();
  ensureFont();
  scheduleRender();
}

const markCustom = () => { state.style.template = 'custom'; };

function initControls() {
  RANGES.forEach(([id, key, fmt]) => {
    $(id).addEventListener('input', e => {
      state.style[key] = +e.target.value;
      if (!key.startsWith('pos')) markCustom();
      $(`val-${id.slice(5)}`).textContent = fmt(e.target.value);
      if (key.startsWith('pos')) $('pos-badge').textContent = `${Math.round(state.style.posX)}% / ${Math.round(state.style.posY)}%`;
      else document.querySelectorAll('.style-card').forEach(c => c.classList.remove('active'));
      scheduleRender();
    });
  });
  COLORS.forEach(([id, key]) => $(id).addEventListener('input', e => { state.style[key] = e.target.value; markCustom(); syncCards(); scheduleRender(); }));
  SELECTS.forEach(([id, key]) => $(id).addEventListener('change', e => {
    state.style[key] = e.target.value; markCustom();
    if (key === 'fontFamily') ensureFont();
    syncStyleControls(); scheduleRender();
  }));
  $('btn-bold').addEventListener('click', () => { state.style.bold = !state.style.bold; markCustom(); syncStyleControls(); ensureFont(); scheduleRender(); });
  $('btn-upper').addEventListener('click', () => { state.style.uppercase = !state.style.uppercase; markCustom(); syncStyleControls(); scheduleRender(); });
  [['align-h-group', 'align', 'align'], ['align-v-group', 'valign', 'vAlign']].forEach(([gid, dk, key]) =>
    document.querySelectorAll(`#${gid} .seg-btn`).forEach(btn => btn.addEventListener('click', () => {
      state.style[key] = btn.dataset[dk]; markCustom(); syncStyleControls(); scheduleRender();
    })));

  $('btn-toggle-sample').addEventListener('click', e => {
    state.showSample = !state.showSample;
    e.target.textContent = state.showSample ? 'Ocultar legenda de exemplo' : 'Mostrar legenda de exemplo';
    scheduleRender();
  });
  $('btn-reset-pos').addEventListener('click', () => {
    state.style.posX = 50; state.style.posY = 85;
    syncStyleControls(); scheduleRender();
  });

  // Sincronização global das legendas
  const off = $('ctrl-sub-offset');
  let recorded = false;
  const setOffset = (v, commit) => {
    if (!recorded) { record(); recorded = true; }
    state.subOffset = Math.round(Math.max(-2, Math.min(2, v)) * 100) / 100;
    $('val-sub-offset').textContent = fmtOffset(state.subOffset);
    off.value = state.subOffset;
    renderTimeline();
    scheduleRender();
    if (commit) recorded = false;
  };
  off.addEventListener('input', () => setOffset(+off.value, false));
  off.addEventListener('change', () => { recorded = false; });
  $('btn-offset-minus').addEventListener('click', () => setOffset(state.subOffset - 0.1, true));
  $('btn-offset-plus').addEventListener('click', () => setOffset(state.subOffset + 0.1, true));
  $('btn-offset-reset').addEventListener('click', () => setOffset(0, true));
}

// ---------------- Arrastar a legenda (com snap no centro) ----------------
function initDrag() {
  let dragging = false;
  els.overlay.addEventListener('pointerdown', e => {
    dragging = true;
    els.overlay.classList.add('dragging');
    els.overlay.setPointerCapture(e.pointerId);
    e.stopPropagation();
  });
  els.overlay.addEventListener('pointermove', e => {
    if (!dragging) return;
    const rect = els.videoStage.getBoundingClientRect(); // já considera o zoom
    if (!rect.width || !rect.height) return;
    let x = ((e.clientX - rect.left) / rect.width) * 100;
    let y = ((e.clientY - rect.top) / rect.height) * 100;
    x = Math.max(5, Math.min(95, x));
    y = Math.max(5, Math.min(95, y));
    const snapX = Math.abs(x - 50) < 2.5, snapY = Math.abs(y - 50) < 2.5;
    if (snapX) x = 50;
    if (snapY) y = 50;
    els.snapX.classList.toggle('visible', snapX);
    els.snapY.classList.toggle('visible', snapY);
    state.style.posX = x;
    state.style.posY = y;
    syncStyleControls();
    scheduleRender();
  });
  const end = () => {
    dragging = false;
    els.overlay.classList.remove('dragging');
    els.snapX.classList.remove('visible');
    els.snapY.classList.remove('visible');
  };
  els.overlay.addEventListener('pointerup', end);
  els.overlay.addEventListener('pointercancel', end);
}

// ---------------- Galeria de estilos (miniaturas) ----------------
const thumbs = new Map(); // id -> canvas

function thumbStyle(tpl) {
  return { ...state.style, ...tpl.look, ...tpl.behavior, posX: 50, posY: 50, vAlign: 'center' };
}

function drawThumb(canvas, tpl, tm) {
  const c = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  const g = c.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, '#23262e'); g.addColorStop(1, '#11131a');
  c.fillStyle = g; c.fillRect(0, 0, W, H);
  c.fillStyle = 'rgba(255,255,255,0.05)';
  c.beginPath(); c.arc(W * 0.78, H * 0.3, H * 0.32, 0, 7); c.fill();
  renderSubtitle(c, W, H, { words: sampleWords(), tm, start: 0 }, thumbStyle(tpl), { kScale: 1.55 });
}

function renderGallery() {
  STYLE_TEMPLATES.forEach(tpl => { const cv = thumbs.get(tpl.id); if (cv) drawThumb(cv, tpl, 1.2); });
}

function syncCards() {
  document.querySelectorAll('.style-card').forEach(c => c.classList.toggle('active', c.dataset.style === state.style.template));
}

export function applyTemplate(id) {
  const tpl = getTemplate(id);
  if (!tpl) return;
  record(); // permite desfazer (Ctrl+Z); texto, tempos e posição não são tocados
  applyTemplateTo(state.style, tpl, { keepLook: $('chk-keep-look').checked });
  state.style.template = id;
  applySubtitleStyle();
  notify(`Estilo "${tpl.name}" aplicado. Ctrl+Z desfaz.`);
}

function initGallery() {
  const box = $('style-gallery');
  STYLE_TEMPLATES.forEach(tpl => {
    const card = document.createElement('button');
    card.className = 'style-card';
    card.dataset.style = tpl.id;
    card.title = tpl.desc;
    card.setAttribute('aria-label', `Estilo ${tpl.name}: ${tpl.desc}`);
    const cv = document.createElement('canvas');
    cv.width = 320; cv.height = 180;
    const label = document.createElement('span');
    label.textContent = tpl.name;
    card.append(cv, label);
    thumbs.set(tpl.id, cv);

    // pré-visualização animada ao passar o mouse
    let hover = 0;
    const loop = () => {
      drawThumb(cv, tpl, ((performance.now() / 1000) * 0.9) % 2.9);
      hover = requestAnimationFrame(loop);
    };
    card.addEventListener('mouseenter', () => { if (!hover) hover = requestAnimationFrame(loop); });
    const stop = () => { cancelAnimationFrame(hover); hover = 0; drawThumb(cv, tpl, 1.2); };
    card.addEventListener('mouseleave', stop);
    card.addEventListener('blur', stop);
    card.addEventListener('click', () => applyTemplate(tpl.id));
    box.appendChild(card);
  });
  renderGallery();
}

export function initSubtitleStyle() {
  initControls();
  initDrag();
  initGallery();
  onStageLayout(resizeSubCanvas);
  syncStyleControls();
  ensureFont();
}
