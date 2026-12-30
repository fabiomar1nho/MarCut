// Relógio visual: timecode e playhead.
import { state, els } from './state.js';
import { formatTime } from './utils.js';

export function updateTimecode() {
  const cur = state.time || 0;
  els.timecode.innerHTML = `${formatTime(cur)} <span class="dim">/ ${formatTime(state.duration)}</span>`;
  els.tlPlayhead.style.left = `${cur * state.pps}px`;
}
