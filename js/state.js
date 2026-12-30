// Estado global e referências do DOM (fonte única de verdade).
export const state = {
  // Projeto: mídias importadas e clipes na timeline (sequência contínua)
  media: [],            // { id, name, file, url, duration, width, height, size }
  // Faixas na ordem visual: vídeo de cima (maior prioridade) p/ baixo, depois áudio.
  tracks: [
    { id: 'V1', kind: 'video', hidden: false, muted: false },
    { id: 'A1', kind: 'audio', muted: false }
  ],
  clips: [],            // { id, mediaId, track, in, out, speed, tStart }  (in/out: s da mídia; tStart: s da timeline)
  pps: 60,              // zoom da timeline: pixels por segundo
  cues: [],             // { id, mediaId, start, end, text }        (tempos da mídia de origem)
  duration: 0,          // duração total da timeline (s)
  time: 0,              // posição do playhead na timeline (s)
  playing: false,
  activeClipId: null,
  selectedClipId: null,
  selectedCueId: null,
  selectionKind: null,  // 'clip' | 'cue' (define o alvo da tecla Delete)
  showSample: false,
  exporting: false,
  subOffset: 0,         // ajuste de sincronização das legendas (s; + atrasa, − adianta)
  view: { zoom: 1, panX: 0, panY: 0 }, // zoom/pan só de visualização (não afeta o arquivo exportado)
  style: {
    template: 'classic',    // id do estilo pronto aplicado (vira 'custom' ao ajustar manualmente)
    // tipografia
    fontFamily: 'Inter',
    fontSize: 28,          // px em um quadro de referência de 720 px de largura (proporcional ao vídeo)
    bold: true,
    uppercase: false,
    letterSpacing: 0,
    wordSpacing: 0,
    lineHeight: 1.25,
    // cores
    color: '#FFFFFF',
    highlightColor: '#FFE600',
    highlightMode: 'color', // 'color' | 'box'
    highlightTextColor: '#111111',
    bgColor: '#000000',
    bgOpacity: 65,
    boxRadius: 6,
    outline: 0,
    outlineColor: '#000000',
    shadow: 0,
    shadowColor: '#000000',
    // layout
    align: 'center',
    vAlign: 'bottom',
    posX: 50,
    posY: 85,
    maxWords: 0,            // 0 = todas as palavras do trecho
    // comportamento
    mode: 'phrase',         // 'phrase' | 'karaoke' | 'word' | 'progressive'
    animation: 'none',      // 'none' | 'fade' | 'pop' | 'slide' | 'bounce'
    animSpeed: 180,         // ms
    animIntensity: 60       // 0–100
  }
};

const $ = id => document.getElementById(id);

export const els = {
  fileInput: $('video-file-input'),
  dropzone: $('dropzone'),
  video: $('video-player'),
  videoStage: $('video-stage'),
  emptyStage: $('empty-stage'),
  overlay: $('subtitle-overlay'),
  subCanvas: $('sub-canvas'),
  viewportWrap: $('viewport-wrap'),
  snapX: $('snap-x'),
  snapY: $('snap-y'),
  playBtn: $('btn-play'),
  playIcon: $('play-icon'),
  timecode: $('timecode-display'),
  cueList: $('cue-list'),
  tlInner: $('tl-inner'),
  tlRuler: $('tl-ruler'),
  tlHeaders: $('tl-headers'),
  tlRows: $('tl-rows'),
  tlScrollX: $('tl-scroll-x'),
  tlSnap: $('tl-snap'),
  tlPlayhead: $('tl-playhead'),
  tlZoom: $('tl-zoom'),
  transcribeBtn: $('btn-transcribe'),
  progressBox: $('progress-box'),
  progressStatus: $('progress-status'),
  progressPct: $('progress-pct'),
  progressFill: $('progress-fill'),
  panelLeft: $('panel-left'),
  panelRight: $('panel-right'),
  sheetBackdrop: $('sheet-backdrop'),
  exportModal: $('export-modal'),
  exportStatus: $('export-status')
};
