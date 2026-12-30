// Renderizador ÚNICO de legendas (canvas): usado no preview e na exportação,
// então o que você vê é exatamente o que sai no vídeo.
// Tudo é função do tempo `tm` (tempo da mídia): determinístico, sem timers (vale ao pausar, arrastar, exportar).
export const REF_W = 720; // largura de referência: tamanhos de fonte/contorno são relativos ao quadro

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const easeOutCubic = t => 1 - Math.pow(1 - t, 3);
const easeOutBack = t => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); };
const easeOutBounce = t => {
  const n = 7.5625, d = 2.75;
  if (t < 1 / d) return n * t * t;
  if (t < 2 / d) return n * (t -= 1.5 / d) * t + 0.75;
  if (t < 2.5 / d) return n * (t -= 2.25 / d) * t + 0.9375;
  return n * (t -= 2.625 / d) * t + 0.984375;
};

const rgb = hex => {
  const c = hex.replace('#', '');
  return [parseInt(c.slice(0, 2), 16), parseInt(c.slice(2, 4), 16), parseInt(c.slice(4, 6), 16)];
};
const mix = (a, b, t) => {
  const A = rgb(a), B = rgb(b);
  return `rgb(${Math.round(A[0] + (B[0] - A[0]) * t)},${Math.round(A[1] + (B[1] - A[1]) * t)},${Math.round(A[2] + (B[2] - A[2]) * t)})`;
};
const rgba = (hex, a) => { const c = rgb(hex); return `rgba(${c[0]},${c[1]},${c[2]},${a})`; };

const cache = new Map();
function measure(ctx, text) {
  const key = `${ctx.font}|${ctx.letterSpacing}|${text}`;
  let w = cache.get(key);
  if (w === undefined) {
    w = ctx.measureText(text).width;
    if (cache.size > 4000) cache.clear();
    cache.set(key, w);
  }
  return w;
}

// Entrada animada: devolve alpha, deslocamento vertical (em fs) e escala para o progresso p (0..1).
function entrance(kind, p, I) {
  switch (kind) {
    case 'fade':   return { alpha: easeOutCubic(p), dy: 0, scale: 1 };
    case 'pop':    return { alpha: clamp(p * 3), dy: 0, scale: (1 - 0.55 * I) + (0.55 * I) * easeOutBack(p) };
    case 'slide':  return { alpha: easeOutCubic(p), dy: (1 - easeOutCubic(p)) * 0.8 * I, scale: 1 };
    case 'bounce': return { alpha: clamp(p * 4), dy: -(1 - easeOutBounce(p)) * 1.0 * I, scale: 1 };
    default:       return { alpha: 1, dy: 0, scale: 1 };
  }
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(x, y, w, h, Math.max(0, r));
  else ctx.rect(x, y, w, h);
}

/**
 * sub:   { words:[{t,s,e}], tm, start }   (tempos em segundos da mídia)
 * s:     estilo (state.style)
 * opts:  { kScale } escala extra (miniaturas)
 * return: { bounds:{x,y,w,h}, words:[{i,x,y,w,h,visible,hl}] } ou null
 */
export function renderSubtitle(ctx, W, H, sub, s, opts = {}) {
  const words = sub?.words;
  if (!words?.length) return null;
  const k = (W / REF_W) * (opts.kScale || 1);
  const tm = sub.tm;
  const I = clamp(s.animIntensity / 100);
  const dur = Math.max(0.04, s.animSpeed / 1000);
  const hlDur = clamp(dur * 0.5, 0.05, 0.25);

  // ----- palavra atual e grupo exibido -----
  const perGroup = s.mode === 'word' ? 1 : (s.maxWords > 0 ? s.maxWords : words.length);
  let ci = -1;
  for (let i = 0; i < words.length; i++) { if (words[i].s <= tm) ci = i; else break; }
  const ref = Math.max(ci, 0);
  const gi = Math.floor(ref / perGroup);
  const a0 = gi * perGroup, b0 = Math.min(words.length, a0 + perGroup);
  const groupStart = gi === 0 ? Math.min(sub.start ?? words[0].s, words[0].s) : words[a0].s;

  // ----- medidas -----
  const fs = s.fontSize * k, lh = fs * s.lineHeight;
  ctx.save();
  ctx.font = `${s.bold ? 700 : 400} ${fs}px '${s.fontFamily}', sans-serif`;
  if ('letterSpacing' in ctx) ctx.letterSpacing = `${s.letterSpacing * k}px`;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.lineJoin = 'round';
  ctx.miterLimit = 2;

  const spaceW = measure(ctx, ' ') + s.wordSpacing * k;
  const items = [];
  for (let i = a0; i < b0; i++) {
    const text = s.uppercase ? words[i].t.toUpperCase() : words[i].t;
    items.push({ i, text, w: measure(ctx, text), x: 0, y: 0 });
  }

  const padX = 12 * k, padY = 6 * k, ovPad = 3 * k;
  const maxInner = 0.88 * W - 2 * ovPad - 2 * padX;
  const lines = [{ items: [], w: 0 }];
  let wrapped = false;
  for (const it of items) {
    const L = lines[lines.length - 1];
    if (L.items.length && L.w + spaceW + it.w > maxInner) { lines.push({ items: [it], w: it.w }); wrapped = true; }
    else { L.w += (L.items.length ? spaceW : 0) + it.w; L.items.push(it); }
  }
  const innerW = wrapped ? maxInner : Math.max(...lines.map(l => l.w));
  const boxW = innerW + 2 * padX, boxH = lines.length * lh + 2 * padY;
  const ovW = boxW + 2 * ovPad, ovH = boxH + 2 * ovPad;
  const cx = (s.posX / 100) * W, py = (s.posY / 100) * H;
  const ovLeft = cx - ovW / 2;
  const ovTop = s.vAlign === 'top' ? py : s.vAlign === 'center' ? py - ovH / 2 : py - ovH;
  const bx = ovLeft + ovPad, by = ovTop + ovPad;

  const x0 = bx + padX;
  lines.forEach((L, li) => {
    let x = s.align === 'left' ? x0 : s.align === 'right' ? x0 + innerW - L.w : x0 + (innerW - L.w) / 2;
    const y = by + padY + li * lh + lh / 2;
    for (const it of L.items) { it.x = x; it.y = y; x += it.w + spaceW; }
  });

  // ----- entrada do grupo (frase/karaokê) ou por palavra (progressiva/palavra) -----
  const perWord = s.mode === 'progressive' || s.mode === 'word';
  const g = perWord ? { alpha: 1, dy: 0, scale: 1 }
    : entrance(s.animation, clamp((tm - groupStart) / dur), I);

  ctx.save();
  ctx.globalAlpha = g.alpha;
  const pcx = bx + boxW / 2, pcy = by + boxH / 2;
  ctx.translate(pcx, pcy + g.dy * fs);
  ctx.scale(g.scale, g.scale);
  ctx.translate(-pcx, -pcy);

  // fundo
  if (s.bgOpacity > 0) {
    ctx.fillStyle = rgba(s.bgColor, s.bgOpacity / 100);
    roundRect(ctx, bx, by, boxW, boxH, s.boxRadius * k);
    ctx.fill();
  }

  // ----- palavras -----
  const info = [];
  const baseHl = s.highlightMode === 'box' ? s.highlightTextColor : s.highlightColor;
  const shadowOn = s.shadow > 0;
  for (const it of items) {
    const i = it.i;
    const visible = s.mode === 'progressive' ? i <= ci : s.mode === 'word' ? i === ref : true;
    const hasNext = i + 1 < b0;
    const aT = clamp((tm - words[i].s) / hlDur);
    const bT = hasNext ? clamp((tm - words[i + 1].s) / hlDur) : 0;
    const hl = s.mode === 'phrase' ? 0 : easeOutCubic(aT) * (1 - easeOutCubic(bT));
    info.push({ i, x: it.x, y: it.y - lh / 2, w: it.w, h: lh, visible, hl });
    if (!visible) continue;

    const e = perWord ? entrance(s.animation, clamp((tm - words[i].s) / dur), I) : { alpha: 1, dy: 0, scale: 1 };
    const pulse = s.animation !== 'none' && s.mode !== 'phrase' ? 1 + 0.12 * I * hl : 1;
    const wcx = it.x + it.w / 2;

    ctx.save();
    ctx.globalAlpha *= e.alpha;
    ctx.translate(wcx, it.y + e.dy * fs);
    ctx.scale(e.scale * pulse, e.scale * pulse);
    ctx.translate(-wcx, -it.y);

    // destaque em caixa atrás da palavra ativa
    if (s.highlightMode === 'box' && hl > 0.01) {
      ctx.save();
      ctx.globalAlpha *= hl;
      ctx.fillStyle = s.highlightColor;
      const px = 6 * k;
      roundRect(ctx, it.x - px, it.y - fs * 0.62, it.w + 2 * px, fs * 1.24, Math.max(4 * k, s.boxRadius * k));
      ctx.fill();
      ctx.restore();
    }

    const color = mix(s.color, baseHl, hl);
    if (s.outline > 0) {
      ctx.lineWidth = s.outline * k;
      ctx.strokeStyle = s.outlineColor;
      if (shadowOn) { ctx.shadowColor = rgba(s.shadowColor, 0.85); ctx.shadowBlur = s.shadow * k; ctx.shadowOffsetY = s.shadow * 0.35 * k; }
      ctx.strokeText(it.text, it.x, it.y);
      ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
    }
    ctx.fillStyle = color;
    if (shadowOn && s.outline <= 0) { ctx.shadowColor = rgba(s.shadowColor, 0.85); ctx.shadowBlur = s.shadow * k; ctx.shadowOffsetY = s.shadow * 0.35 * k; }
    ctx.fillText(it.text, it.x, it.y);
    ctx.restore();
  }
  ctx.restore(); // grupo
  ctx.restore(); // fonte/estado
  return { bounds: { x: ovLeft, y: ovTop, w: ovW, h: ovH }, words: info, currentWord: ci, groupStart: a0 };
}
