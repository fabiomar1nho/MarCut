// Editor de trechos de legenda (lista no painel esquerdo).
// Os tempos mostrados são da MÍDIA de origem; na timeline o trecho acompanha os clipes.
import { state, els } from './state.js';
import { renderTimeline, setCueSelectHandler } from './timeline.js';
import { updateActiveSubtitle } from './subtitles.js';
import { newCueId, sortCues, cueSegments } from './cue-model.js';
import { syncWordsText, retimeWords } from './subtitle-words.js';
import { record } from './history.js';
import { seek } from './engine.js';
import { topClipAt, sourceTime, getMedia } from './project.js';
import { refreshSelection } from './editor.js';

function markActiveCard(scrollIntoView = false) {
  els.cueList.querySelectorAll('.cue-item').forEach(card => {
    const active = card.dataset.id === state.selectedCueId;
    card.classList.toggle('active', active);
    if (active && scrollIntoView) card.scrollIntoView({ block: 'nearest' });
  });
}

// Seleciona um trecho sem reconstruir a lista (preserva foco e cursor).
export function selectCue(id, { seekTo = null } = {}) {
  state.selectedCueId = id;
  state.selectionKind = 'cue';
  if (seekTo !== null) seek(seekTo);
  markActiveCard(seekTo !== null);
  refreshSelection();
}

export function deleteSelectedCue() {
  if (!state.selectedCueId || state.exporting) return;
  record();
  state.cues = state.cues.filter(c => c.id !== state.selectedCueId);
  state.selectedCueId = null;
  renderCues();
  updateActiveSubtitle();
  refreshSelection();
}

function buildCard(cue) {
  const card = document.createElement('div');
  const segs = cueSegments(cue);
  card.className = `cue-item ${cue.id === state.selectedCueId ? 'active' : ''}`;
  card.dataset.id = cue.id;
  if (!segs.length) { card.style.opacity = '0.55'; card.title = 'Este trecho está fora dos clipes atuais da timeline.'; }

  const head = document.createElement('div');
  head.className = 'cue-head';
  const times = document.createElement('div');
  times.className = 'cue-times';
  const mkInput = (key, label) => {
    const input = document.createElement('input');
    input.className = 'cue-time-input';
    input.type = 'number';
    input.step = '0.1';
    input.min = '0';
    input.value = cue[key].toFixed(1);
    input.setAttribute('aria-label', label);
    return input;
  };
  const startIn = mkInput('start', 'Início do trecho (segundos da mídia)');
  const endIn = mkInput('end', 'Fim do trecho (segundos da mídia)');
  const arrow = document.createElement('span');
  arrow.textContent = '→';
  times.append(startIn, arrow, endIn);

  const jump = document.createElement('button');
  jump.style.cssText = 'color:var(--text-secondary);font-size:11px;';
  jump.textContent = 'Ir';
  jump.setAttribute('aria-label', 'Ir para o trecho na timeline');
  jump.disabled = !segs.length;
  head.append(times, jump);

  const ta = document.createElement('textarea');
  ta.className = 'cue-text';
  ta.value = cue.text; // atribuição segura: nunca interpreta HTML
  ta.setAttribute('aria-label', 'Texto da legenda');
  card.append(head);

  if (state.media.length > 1) {
    const tag = document.createElement('div');
    tag.style.cssText = 'font-size:10px;color:var(--text-secondary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;';
    tag.textContent = getMedia(cue.mediaId)?.name || '';
    card.append(tag);
  }
  card.append(ta);
  const src = document.createElement('div');
  src.className = 'hint';
  const paintSrc = () => { src.textContent = cue.wordsSrc === 'whisper' ? 'Tempos por palavra: Whisper' : 'Tempos por palavra: estimados'; };
  paintSrc();
  card.append(src);

  card.addEventListener('click', () => { if (state.selectedCueId !== cue.id || state.selectionKind !== 'cue') selectCue(cue.id); });
  jump.addEventListener('click', e => { e.stopPropagation(); if (segs[0]) seek(segs[0].start); });

  startIn.addEventListener('change', () => {
    record();
    const o0 = cue.start, o1 = cue.end;
    cue.start = Math.max(0, +startIn.value || 0);
    if (cue.end <= cue.start) cue.end = cue.start + 0.1;
    retimeWords(cue, o0, o1);
    const before = state.cues.indexOf(cue);
    sortCues();
    if (state.cues.indexOf(cue) !== before) renderCues();
    else { endIn.value = cue.end.toFixed(1); renderTimeline(); }
    updateActiveSubtitle();
  });
  endIn.addEventListener('change', () => {
    record();
    const o0 = cue.start, o1 = cue.end;
    cue.end = Math.max(cue.start + 0.1, +endIn.value || 0);
    retimeWords(cue, o0, o1);
    endIn.value = cue.end.toFixed(1);
    renderTimeline();
    updateActiveSubtitle();
  });

  let typingRecorded = false; // um registro de histórico por sessão de digitação
  ta.addEventListener('focus', () => { typingRecorded = false; });
  ta.addEventListener('input', () => {
    if (!typingRecorded) { record(); typingRecorded = true; }
    cue.text = ta.value;
    syncWordsText(cue); // mantém os tempos das palavras (ou reestima se a contagem mudou)
    paintSrc();
    updateActiveSubtitle();
    renderTimeline();
  });
  return card;
}

export function renderCues() {
  if (!state.cues.length) {
    els.cueList.innerHTML = '<div style="color:var(--text-secondary);font-size:12px;text-align:center;padding:16px 6px;">Nenhuma legenda ainda. Use a aba <strong>Whisper</strong> ou adicione manualmente.</div>';
  } else {
    sortCues();
    els.cueList.replaceChildren(...state.cues.map(buildCard));
  }
  renderTimeline();
}

export function initCues() {
  setCueSelectHandler(selectCue);

  document.getElementById('btn-add-cue').addEventListener('click', () => {
    if (state.exporting) return;
    const clip = topClipAt(state.time);
    if (!clip) return;
    const media = getMedia(clip.mediaId);
    const start = Math.min(sourceTime(clip, state.time), Math.max(0, media.duration - 0.5));
    const end = Math.min(media.duration, start + 3);
    record();
    const id = newCueId();
    state.cues.push({ id, mediaId: clip.mediaId, start, end, text: 'Novo trecho de legenda' });
    state.selectedCueId = id;
    state.selectionKind = 'cue';
    renderCues();
    markActiveCard(true);
    updateActiveSubtitle();
    refreshSelection();
  });

  document.getElementById('btn-delete-cue').addEventListener('click', deleteSelectedCue);
}
