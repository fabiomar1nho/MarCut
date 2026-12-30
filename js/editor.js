// Ações de edição: orquestram modelo (project.js), histórico e atualização da interface.
// A interface se registra via onStructureChange/onSelectionChange (evita imports circulares).
import { state } from './state.js';
import * as P from './project.js';
import { undo as hUndo, redo as hRedo, setRestoreHandler } from './history.js';
import { reload, pause, resync } from './engine.js';
import { notify } from './ui.js';

const structure = [];
const selection = [];
export const onStructureChange = fn => { structure.push(fn); };
export const onSelectionChange = fn => { selection.push(fn); };
export const refreshSelection = () => selection.forEach(f => f());

// Recalcula a timeline, saneia seleções e redesenha tudo.
export function refreshAll({ reloadPlayer = true } = {}) {
  P.relayout();
  if (state.selectedClipId && !P.getClip(state.selectedClipId)) state.selectedClipId = null;
  if (state.selectedCueId && !state.cues.some(c => c.id === state.selectedCueId)) state.selectedCueId = null;
  state.time = Math.min(state.time, state.duration);
  structure.forEach(f => f());
  selection.forEach(f => f());
  return reloadPlayer ? reload() : Promise.resolve();
}
setRestoreHandler(() => refreshAll());

const blocked = () => state.exporting;

// quiet: só atualiza o estado (o chamador redesenha depois, p.ex. durante um arrasto).
export function selectClip(id, { quiet = false } = {}) {
  state.selectedClipId = id;
  state.selectionKind = id ? 'clip' : state.selectionKind;
  if (!quiet) refreshSelection();
}

export function addClipFromMedia(mediaId, kind = null) {
  if (blocked()) return Promise.resolve();
  const c = P.appendClip(mediaId, kind);
  if (!c) { notify('Esta mídia não tem imagem: ela só pode entrar na faixa de áudio.'); return Promise.resolve(); }
  state.selectedClipId = c.id;
  state.selectionKind = 'clip';
  return refreshAll();
}

export function splitAtPlayhead() {
  if (blocked()) return;
  const right = P.splitAt(state.time, state.selectedClipId);
  if (!right) { notify('Posicione o playhead dentro de um clipe, longe das bordas, para dividir.'); return; }
  state.selectedClipId = right.id;
  state.selectionKind = 'clip';
  refreshAll();
}

// ripple=true fecha o espaço deixado na faixa.
export function deleteSelectedClip(ripple = false) {
  if (blocked() || !state.selectedClipId) return;
  if (P.removeClip(state.selectedClipId, { ripple })) {
    state.selectedClipId = null;
    refreshAll();
  }
}

function apply(ok, msg) {
  if (ok) refreshAll();
  else { if (msg) notify(msg); refreshSelection(); }
}

export function changeSpeed(v) {
  if (blocked() || !state.selectedClipId) return;
  apply(P.setSpeed(state.selectedClipId, v));
}

export function changeDuration(d) {
  if (blocked() || !state.selectedClipId) return;
  apply(P.setDuration(state.selectedClipId, d), 'Duração fora do limite (velocidade entre 0,25× e 4×).');
}

export function changeTrim(part) {
  if (blocked() || !state.selectedClipId) return;
  apply(P.setTrim(state.selectedClipId, part), 'Início/fim inválidos para este clipe.');
}

function playheadInsideSelected() {
  const c = P.getClip(state.selectedClipId);
  if (!c || state.time <= c.tStart || state.time >= P.clipEnd(c)) { notify('Posicione o playhead dentro do clipe selecionado.'); return null; }
  return c;
}

// Corta o início/fim até o playhead; o que sobra permanece onde estava na timeline.
export function trimStartToPlayhead() {
  if (blocked() || !state.selectedClipId) return;
  const c = playheadInsideSelected();
  if (c) apply(P.trimStartTo(c.id, state.time), 'Sobraria menos de 0,1 s no clipe.');
}

export function trimEndToPlayhead() {
  if (blocked() || !state.selectedClipId) return;
  const c = playheadInsideSelected();
  if (c) apply(P.trimEndTo(c.id, state.time), 'Sobraria menos de 0,1 s no clipe.');
}

export function moveSelected(dir) {
  if (blocked() || !state.selectedClipId) return;
  apply(P.moveClip(state.selectedClipId, dir));
}

export function duplicateSelected() {
  if (blocked() || !state.selectedClipId) return;
  const copy = P.duplicateClip(state.selectedClipId);
  if (copy) { state.selectedClipId = copy.id; refreshAll(); }
}

export function doUndo() { if (!blocked()) { pause(); hUndo(); } }
export function doRedo() { if (!blocked()) { pause(); hRedo(); } }

// ---------- Faixas ----------
export function addTrackAct(kind) {
  if (blocked()) return;
  if (!P.addTrack(kind)) { notify(`Limite de ${P.MAX_TRACKS} faixas de ${kind === 'video' ? 'vídeo' : 'áudio'}.`); return; }
  refreshAll({ reloadPlayer: false });
}

export function removeTrackAct(id) {
  if (blocked()) return;
  if (!P.removeTrack(id)) { notify('Só é possível remover faixas vazias (mantenha ao menos uma de cada tipo).'); return; }
  refreshAll({ reloadPlayer: false });
}

export function toggleTrackAct(id, prop) {
  if (blocked()) return;
  if (P.toggleTrack(id, prop)) refreshAll();
}

// ---------- Áudio do clipe ----------
export function changeVolume(v) {
  if (blocked() || !state.selectedClipId) return;
  if (P.setVolume(state.selectedClipId, v)) { refreshAll({ reloadPlayer: false }); resync(); }
  else { refreshSelection(); resync(); }
}

export function toggleSelectedMute() {
  if (blocked() || !state.selectedClipId) return;
  if (P.toggleClipMute(state.selectedClipId)) { refreshAll({ reloadPlayer: false }); resync(); }
}

export function detachSelectedAudio() {
  if (blocked() || !state.selectedClipId) return;
  const a = P.detachAudio(state.selectedClipId);
  if (!a) { notify('Só clipes de vídeo têm áudio para separar (e há no máximo 4 faixas de áudio).'); return; }
  notify('Áudio separado na faixa ' + a.track + '. O som do vídeo foi silenciado.');
  refreshAll();
}
