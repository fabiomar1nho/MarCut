// Desfazer/refazer por snapshots (clipes, faixas, legendas, estilo, ajuste de sincronização e seleção).
import { state } from './state.js';

const LIMIT = 100;
const past = [];
const future = [];
let onRestore = () => {};

export const setRestoreHandler = fn => { onRestore = fn; };

const snap = () => JSON.stringify({
  clips: state.clips,
  tracks: state.tracks,
  cues: state.cues,
  style: state.style,
  subOffset: state.subOffset,
  selClip: state.selectedClipId,
  selCue: state.selectedCueId
});

function apply(json) {
  const o = JSON.parse(json);
  state.clips = o.clips;
  state.tracks = o.tracks;
  state.cues = o.cues;
  state.style = o.style;
  state.subOffset = o.subOffset;
  state.selectedClipId = o.selClip;
  state.selectedCueId = o.selCue;
  onRestore();
}

// Chamar ANTES de alterar o projeto.
export function record() {
  past.push(snap());
  if (past.length > LIMIT) past.shift();
  future.length = 0;
}

export function undo() {
  if (!past.length) return false;
  future.push(snap());
  apply(past.pop());
  return true;
}

export function redo() {
  if (!future.length) return false;
  past.push(snap());
  apply(future.pop());
  return true;
}

export const canUndo = () => past.length > 0;
export const canRedo = () => future.length > 0;
