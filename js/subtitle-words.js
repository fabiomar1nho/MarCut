// Tempos por palavra: estimativa, sincronização com o texto editado e re-escala.
export const tokenize = text => text.trim().split(/\s+/).filter(Boolean);

// Distribui [start, end] entre as palavras proporcionalmente ao tamanho (com pausa após pontuação).
export function estimateWords(text, start, end) {
  const toks = tokenize(text);
  if (!toks.length) return [];
  const weight = toks.map(t => Math.max(1, t.length) + (/[.!?…]$/.test(t) ? 3 : /[,;:]$/.test(t) ? 1.5 : 0));
  const total = weight.reduce((a, b) => a + b, 0);
  const dur = Math.max(0.05, end - start);
  let t = start;
  return toks.map((tok, i) => {
    const s = t;
    t += (dur * weight[i]) / total;
    return { t: tok, s, e: i === toks.length - 1 ? end : t };
  });
}

// Garante cue.words (estimadas quando não vieram do Whisper).
export function ensureWords(cue) {
  if (!cue.words?.length) {
    cue.words = estimateWords(cue.text, cue.start, cue.end);
    cue.wordsSrc = 'est';
  }
  return cue.words;
}

// Após editar o texto: mantém os tempos se a contagem de palavras não mudou; senão, reestima.
export function syncWordsText(cue) {
  const toks = tokenize(cue.text);
  if (cue.words?.length === toks.length) cue.words.forEach((w, i) => { w.t = toks[i]; });
  else { cue.words = estimateWords(cue.text, cue.start, cue.end); cue.wordsSrc = 'est'; }
}

// Após mudar início/fim do trecho: re-escala os tempos das palavras para a nova janela.
export function retimeWords(cue, oldStart, oldEnd) {
  if (!cue.words?.length) return;
  const span = oldEnd - oldStart;
  if (span <= 0) { cue.words = estimateWords(cue.text, cue.start, cue.end); cue.wordsSrc = 'est'; return; }
  const f = t => cue.start + ((t - oldStart) / span) * (cue.end - cue.start);
  cue.words.forEach(w => { w.s = f(w.s); w.e = f(w.e); });
}

// Agrupa palavras (com tempo) em trechos de legenda: quebra em pontuação final, pausas longas ou excesso.
export function groupWordsIntoCues(words, { maxWords = 10, maxDur = 5.5, gap = 0.7 } = {}) {
  const out = [];
  let cur = [];
  const flush = () => { if (cur.length) { out.push(cur); cur = []; } };
  words.forEach((w, i) => {
    cur.push(w);
    const next = words[i + 1];
    const endsSentence = /[.!?…]["')\]]?$/.test(w.t);
    const bigGap = next && next.s - w.e > gap;
    const tooLong = cur.length >= maxWords || (w.e - cur[0].s) > maxDur;
    if (endsSentence || bigGap || tooLong) flush();
  });
  flush();
  return out;
}
