// Timeline multifaixa: régua, cabeçalhos de faixa, clipes, legendas, zoom e scrub.
import { state, els } from './state.js';
import { seek, onTime } from './engine.js';
import * as P from './project.js';
import { timelineCues } from './cue-model.js';
import { selectClip, addTrackAct, removeTrackAct, toggleTrackAct } from './editor.js';
import { beginClipDrag, getSnapTime } from './clip-drag.js';

const MIN_PPS = 4, MAX_PPS = 400;
const NS = 'http://www.w3.org/2000/svg';

let onCueSelect = null;
export function setCueSelectHandler(fn) { onCueSelect = fn; }

// ---------- Zoom ----------
const sliderToPps = v => MIN_PPS * Math.pow(MAX_PPS / MIN_PPS, v / 100);
const ppsToSlider = p => (Math.log(p / MIN_PPS) / Math.log(MAX_PPS / MIN_PPS)) * 100;

export function setPps(pps, anchorClientX = null) {
  const sc = els.tlScrollX;
  pps = P.clamp(pps, MIN_PPS, MAX_PPS);
  const rect = sc.getBoundingClientRect();
  const ax = anchorClientX ?? rect.left + sc.clientWidth / 2;
  const anchorT = (ax - rect.left + sc.scrollLeft) / state.pps; // tempo sob a âncora
  state.pps = pps;
  els.tlZoom.value = ppsToSlider(pps);
  renderTimeline();
  sc.scrollLeft = Math.max(0, anchorT * pps - (ax - rect.left));
}

export function fitTimeline() {
  const w = els.tlScrollX.clientWidth || 600;
  setPps((w - 40) / Math.max(state.duration, 2));
  els.tlScrollX.scrollLeft = 0;
}

// ---------- Desenho ----------
function svgIcon(paths) {
  const s = document.createElementNS(NS, 'svg');
  s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('class', 'icon');
  s.innerHTML = paths;
  return s;
}
const ICON_EYE = '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>';
const ICON_SPK = '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/>';

function headBtn(title, icon, on, handler) {
  const b = document.createElement('button');
  b.className = `tl-head-btn${on ? '' : ' off'}`;
  b.title = title;
  b.setAttribute('aria-label', title);
  b.appendChild(svgIcon(icon));
  b.addEventListener('click', handler);
  return b;
}

function renderHeaders() {
  const box = els.tlHeaders;
  box.replaceChildren();
  const spacer = document.createElement('div');
  spacer.className = 'tl-head-spacer';
  box.appendChild(spacer);

  const row = (label, cls = '') => {
    const h = document.createElement('div');
    h.className = `tl-head ${cls}`;
    const n = document.createElement('span');
    n.className = 'tl-head-name';
    n.textContent = label;
    h.appendChild(n);
    box.appendChild(h);
    return h;
  };

  row('Legendas', 'captions');
  state.tracks.forEach(t => {
    const h = row(t.id, t.kind);
    if (t.kind === 'video') h.appendChild(headBtn(t.hidden ? 'Mostrar faixa' : 'Ocultar faixa', ICON_EYE, !t.hidden, () => toggleTrackAct(t.id, 'hidden')));
    h.appendChild(headBtn(t.muted ? 'Ativar som da faixa' : 'Silenciar faixa', ICON_SPK, !t.muted, () => toggleTrackAct(t.id, 'muted')));
    const empty = !state.clips.some(c => c.track === t.id);
    if (empty && P.tracksOf(t.kind).length > 1) {
      const x = document.createElement('button');
      x.className = 'tl-head-btn';
      x.textContent = '×';
      x.title = 'Remover faixa vazia';
      x.setAttribute('aria-label', 'Remover faixa vazia');
      x.addEventListener('click', () => removeTrackAct(t.id));
      h.appendChild(x);
    }
  });

  const add = document.createElement('div');
  add.className = 'tl-head-add';
  [['video', '+ Vídeo'], ['audio', '+ Áudio']].forEach(([kind, label]) => {
    const b = document.createElement('button');
    b.textContent = label;
    b.setAttribute('aria-label', `Adicionar faixa de ${kind === 'video' ? 'vídeo' : 'áudio'}`);
    b.addEventListener('click', () => addTrackAct(kind));
    add.appendChild(b);
  });
  box.appendChild(add);
}

function renderRuler(width) {
  const ruler = els.tlRuler;
  ruler.replaceChildren();
  const steps = [0.1, 0.25, 0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 1800];
  const step = steps.find(s => s * state.pps >= 70) || 3600;
  const fmt = t => {
    const m = Math.floor(t / 60), s = t - m * 60;
    return `${m}:${(step < 1 ? s.toFixed(step < 0.25 ? 2 : 1) : String(Math.floor(s))).padStart(step < 1 ? 4 : 2, '0')}`;
  };
  const total = width / state.pps;
  for (let t = 0; t <= total; t += step) {
    const x = t * state.pps;
    const tick = document.createElement('div');
    tick.className = 'tl-tick';
    tick.style.left = `${x}px`;
    const label = document.createElement('span');
    label.textContent = fmt(Math.round(t * 1000) / 1000);
    tick.appendChild(label);
    ruler.appendChild(tick);
    for (let i = 1; i < 5; i++) {
      const mx = x + (step * state.pps * i) / 5;
      if (mx > width) break;
      const mt = document.createElement('div');
      mt.className = 'tl-tick minor';
      mt.style.left = `${mx}px`;
      ruler.appendChild(mt);
    }
  }
}

function buildClip(c) {
  const media = P.getMedia(c.mediaId);
  const track = P.getTrack(c.track);
  const el = document.createElement('div');
  el.className = `tl-clip ${track.kind}${c.id === state.selectedClipId ? ' selected' : ''}`;
  el.dataset.id = c.id;
  el.style.left = `${c.tStart * state.pps}px`;
  el.style.width = `${Math.max(6, P.clipLen(c) * state.pps)}px`;

  const hl = document.createElement('div');
  hl.className = 'tl-handle l';
  const hr = document.createElement('div');
  hr.className = 'tl-handle r';
  const name = document.createElement('span');
  name.className = 'tl-clip-name';
  name.textContent = media?.name || 'Clipe';
  el.append(hl, name);
  if (Math.abs(c.speed - 1) > 1e-6) {
    const badge = document.createElement('span');
    badge.className = 'tl-clip-badge';
    badge.textContent = `${+c.speed.toFixed(2)}×`;
    el.appendChild(badge);
  }
  const vol = c.volume ?? 1;
  if (c.mute || Math.abs(vol - 1) > 0.005) {
    const vb = document.createElement('span');
    vb.className = 'tl-clip-badge vol';
    vb.textContent = c.mute ? 'mudo' : `${Math.round(vol * 100)}%`;
    el.appendChild(vb);
  }
  el.appendChild(hr);

  el.addEventListener('pointerdown', e => {
    const mode = e.target === hl ? 'trimL' : e.target === hr ? 'trimR' : 'move';
    beginClipDrag(e, c.id, mode);
  });
  return el;
}

function renderRows() {
  els.tlRows.replaceChildren();

  // Linha de legendas
  const capRow = document.createElement('div');
  capRow.className = 'tl-row captions';
  timelineCues().forEach(seg => {
    const b = document.createElement('div');
    b.className = `tl-cue-block ${seg.cueId === state.selectedCueId ? 'active' : ''}`;
    b.style.left = `${seg.start * state.pps}px`;
    b.style.width = `${Math.max(6, (seg.end - seg.start) * state.pps)}px`;
    b.textContent = seg.text;
    b.addEventListener('click', () => onCueSelect?.(seg.cueId, { seekTo: seg.start }));
    capRow.appendChild(b);
  });
  els.tlRows.appendChild(capRow);

  state.tracks.forEach(t => {
    const row = document.createElement('div');
    row.className = `tl-row ${t.kind}${t.hidden || t.muted ? ' dim' : ''}`;
    row.dataset.track = t.id;
    state.clips.filter(c => c.track === t.id).forEach(c => row.appendChild(buildClip(c)));
    els.tlRows.appendChild(row);
  });

  if (!state.clips.length) {
    const hint = document.createElement('span');
    hint.className = 'tl-empty';
    hint.textContent = 'Importe um vídeo ou áudio para começar';
    els.tlRows.children[1]?.appendChild(hint);
  }
  const addSpacer = document.createElement('div');
  addSpacer.className = 'tl-row-spacer';
  els.tlRows.appendChild(addSpacer);
}

export function renderTimeline() {
  const viewW = els.tlScrollX.clientWidth || 600;
  const width = Math.max(viewW, state.duration * state.pps + viewW * 0.5);
  els.tlInner.style.width = `${width}px`;
  renderRuler(width);
  renderHeaders();
  renderRows();
  els.tlPlayhead.style.left = `${state.time * state.pps}px`;
  const snap = getSnapTime();
  els.tlSnap.style.display = snap === null ? 'none' : 'block';
}

// ---------- Interação ----------
function timeFromX(clientX) {
  return (clientX - els.tlInner.getBoundingClientRect().left) / state.pps;
}

export function initTimeline() {
  els.tlZoom.value = ppsToSlider(state.pps);
  let scrubbing = false;
  const scrubTo = e => { if (state.duration && !state.exporting) seek(Math.max(0, Math.min(state.duration, timeFromX(e.clientX)))); };

  els.tlRuler.addEventListener('pointerdown', e => {
    scrubbing = true;
    els.tlRuler.setPointerCapture(e.pointerId);
    scrubTo(e);
  });
  els.tlRuler.addEventListener('pointermove', e => { if (scrubbing) scrubTo(e); });
  const end = () => { scrubbing = false; };
  els.tlRuler.addEventListener('pointerup', end);
  els.tlRuler.addEventListener('pointercancel', end);

  // Clique em área vazia de uma faixa: desseleciona e posiciona o playhead.
  els.tlRows.addEventListener('pointerdown', e => {
    if (!e.target.classList.contains('tl-row') || e.button) return;
    selectClip(null);
    scrubTo(e);
  });

  els.tlZoom.addEventListener('input', () => setPps(sliderToPps(+els.tlZoom.value)));
  document.getElementById('btn-fit').addEventListener('click', fitTimeline);
  els.tlScrollX.addEventListener('wheel', e => {
    if (!(e.ctrlKey || e.metaKey)) return;
    e.preventDefault();
    setPps(state.pps * (e.deltaY < 0 ? 1.15 : 1 / 1.15), e.clientX);
  }, { passive: false });

  // Mantém o playhead visível.
  onTime(() => {
    const sc = els.tlScrollX;
    const x = state.time * state.pps;
    if (x > sc.scrollLeft + sc.clientWidth - 30 || x < sc.scrollLeft) sc.scrollLeft = Math.max(0, x - 40);
  });
  window.addEventListener('resize', renderTimeline);
}
