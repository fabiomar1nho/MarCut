// Navegação de abas (desktop) e bottom sheets (mobile).
import { els } from './state.js';

export function closeSheets() {
  els.panelLeft.classList.remove('sheet-open');
  els.panelRight.classList.remove('sheet-open');
  els.sheetBackdrop.classList.remove('visible');
  document.querySelectorAll('.dock-btn').forEach(b => b.classList.remove('active'));
}

export function initUI() {
  document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const target = btn.dataset.tab;
      document.querySelectorAll('.tab-btn').forEach(b => b.classList.toggle('active', b === btn));
      document.querySelectorAll('.panel-section').forEach(s => s.classList.toggle('active', s.id === `tab-${target}`));
    });
  });

  document.querySelectorAll('.dock-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const isLeft = btn.dataset.mobilePanel === 'left';
      const targetPanel = isLeft ? els.panelLeft : els.panelRight;
      const alreadyOpen = targetPanel.classList.contains('sheet-open') && (!isLeft || btn.classList.contains('active'));
      closeSheets();
      if (!alreadyOpen) {
        if (isLeft && btn.dataset.tab) {
          document.querySelector(`.tab-btn[data-tab="${btn.dataset.tab}"]`)?.click();
        }
        targetPanel.classList.add('sheet-open');
        els.sheetBackdrop.classList.add('visible');
        btn.classList.add('active');
      }
    });
  });
  els.sheetBackdrop.addEventListener('click', closeSheets);
  document.getElementById('btn-mobile-close').addEventListener('click', closeSheets);
}

// Aviso rápido (toast) não bloqueante.
let toastTimer = 0;
export function notify(msg) {
  let el = document.getElementById('toast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'toast';
    el.setAttribute('role', 'status');
    document.body.appendChild(el);
  }
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2800);
}
