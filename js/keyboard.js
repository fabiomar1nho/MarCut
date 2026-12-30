// Atalhos: Espaço, S (dividir), Delete, Ctrl+Z / Ctrl+Shift+Z / Ctrl+Y, setas, + / − / 0 (zoom do preview) e Esc.
import { state, els } from './state.js';
import { closeSheets } from './ui.js';
import { togglePlay, seekBy } from './player.js';
import { deleteSelectedCue } from './cues.js';
import { splitAtPlayhead, deleteSelectedClip, doUndo, doRedo } from './editor.js';
import { zoomIn, zoomOut, resetView } from './viewport.js';

export function initKeyboard() {
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      if (!state.exporting) els.exportModal.classList.remove('open');
      closeSheets();
      return;
    }
    const t = e.target;
    const typing = t.isContentEditable || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' ||
      (t.tagName === 'INPUT' && !['range', 'color', 'checkbox', 'file'].includes(t.type));
    if (typing) return; // campos de texto mantêm o desfazer nativo

    if ((e.ctrlKey || e.metaKey) && !e.altKey) {
      const k = e.key.toLowerCase();
      if (k === 'z') { e.preventDefault(); e.shiftKey ? doRedo() : doUndo(); }
      else if (k === 'y') { e.preventDefault(); doRedo(); }
      return;
    }
    if (e.altKey) return;

    if (e.code === 'Space') {
      if (t.tagName === 'BUTTON') return; // o botão já trata o próprio clique
      e.preventDefault();
      togglePlay();
    } else if (e.key === 's' || e.key === 'S') {
      e.preventDefault();
      splitAtPlayhead();
    } else if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault();
      if (state.selectionKind === 'cue') deleteSelectedCue();
      else deleteSelectedClip(e.shiftKey); // Shift+Delete: fecha o espaço
    } else if (e.key === '+' || e.key === '=') {
      e.preventDefault(); zoomIn();
    } else if (e.key === '-') {
      e.preventDefault(); zoomOut();
    } else if (e.key === '0') {
      e.preventDefault(); resetView();
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      if (t.tagName === 'INPUT') return; // sliders usam as setas
      e.preventDefault();
      const step = e.shiftKey ? 1 : 1 / 30;
      seekBy(e.key === 'ArrowLeft' ? -step : step);
    }
  });
}
