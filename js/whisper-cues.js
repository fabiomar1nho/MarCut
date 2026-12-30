// Converte o resultado do Whisper em trechos de legenda (função pura, sem DOM).
//  - precise=true : `chunks` são PALAVRAS com tempo (return_timestamps:'word') → agrupa em frases.
//  - precise=false: `chunks` são frases → as palavras recebem tempo estimado.
import { estimateWords, groupWordsIntoCues } from './subtitle-words.js';

const ONLY_PUNCT = /^[\p{P}\p{S}\s]+$/u;

export function wordsFromChunks(chunks, duration) {
  const words = [];
  for (const ch of chunks) {
    const t = (ch.text || '').trim();
    const s = ch.timestamp?.[0];
    if (!t || s == null) continue;
    if (ONLY_PUNCT.test(t) && words.length) { words[words.length - 1].t += t; continue; } // pontuação solta vai para a palavra anterior
    words.push({ t, s, e: ch.timestamp?.[1] ?? null });
  }
  words.forEach((w, i) => {
    if (w.e == null || w.e <= w.s) {
      const n = words[i + 1];
      w.e = n ? Math.max(w.s + 0.05, Math.min(n.s, w.s + 0.6)) : w.s + 0.4;
    }
    w.e = Math.min(w.e, duration);
  });
  return words.filter(w => w.s < duration);
}

export function cuesFromChunks(chunks, { precise, mediaId, duration, newId }) {
  if (precise) {
    return groupWordsIntoCues(wordsFromChunks(chunks, duration)).map(g => ({
      id: newId(), mediaId,
      start: g[0].s, end: g[g.length - 1].e,
      text: g.map(w => w.t).join(' '),
      words: g.map(w => ({ ...w })),
      wordsSrc: 'whisper'
    }));
  }
  return chunks.map((ch, idx) => {
    const start = ch.timestamp?.[0] ?? idx * 3;
    const end = Math.min(duration, ch.timestamp?.[1] ?? start + 3);
    const text = (ch.text || '').trim();
    return { id: newId(), mediaId, start, end, text, words: estimateWords(text, start, end), wordsSrc: 'est' };
  }).filter(c => c.text.length > 0 && c.end > c.start);
}
