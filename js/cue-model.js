// Modelo das legendas. Cada trecho pertence a uma mídia (tempos de origem) e aparece
// em todos os clipes elegíveis que usam o trecho correspondente (acompanha corte, velocidade e posição).
import { state } from './state.js';
import { getTrack, getMedia, trackIndex, sourceTime, timelineTime, clipEnd } from './project.js';
import { ensureWords } from './subtitle-words.js';

let seq = 0;
export const newCueId = () => `cue-${Date.now().toString(36)}-${++seq}`;

export function sortCues() {
  state.cues.sort((a, b) => a.start - b.start || a.end - b.end);
}

// Elegíveis: clipes de faixas de vídeo visíveis e clipes de áudio puro (sem imagem).
function eligibleClips() {
  return state.clips.filter(c => {
    const t = getTrack(c.track);
    if (!t) return false;
    return (t.kind === 'video' && !t.hidden) || (t.kind === 'audio' && !getMedia(c.mediaId)?.width);
  });
}

export const subOffset = () => state.subOffset || 0;

// Legenda ativa no instante T da timeline: { cue, tm, words, start }.
// `tm` é o tempo da mídia já descontado o ajuste de sincronização (compara direto com cue.start/words[].s).
export function getSubtitleAt(T) {
  const off = subOffset();
  const hits = eligibleClips()
    .filter(c => T >= c.tStart && T <= clipEnd(c))
    .sort((a, b) => trackIndex(a.track) - trackIndex(b.track));
  for (const c of hits) {
    const tm = sourceTime(c, T) - off;
    for (const q of state.cues) {
      if (q.start > tm) break; // lista ordenada por início
      if (q.mediaId === c.mediaId && tm <= q.end) return { cue: q, tm, words: ensureWords(q), start: q.start };
    }
  }
  return null;
}

export const getActiveCue = T => getSubtitleAt(T)?.cue ?? null;

// Trechos projetados na timeline: um segmento por (trecho × clipe) que se sobrepõe.
export function cueSegments(cue) {
  const out = [];
  for (const c of eligibleClips()) {
    if (c.mediaId !== cue.mediaId) continue;
    const off = subOffset();
    const a = Math.max(cue.start + off, c.in);
    const b = Math.min(cue.end + off, c.out);
    if (b > a) out.push({ cueId: cue.id, clipId: c.id, text: cue.text, start: timelineTime(c, a), end: timelineTime(c, b) });
  }
  return out;
}

export function timelineCues() {
  return state.cues.flatMap(cueSegments).sort((a, b) => a.start - b.start);
}
