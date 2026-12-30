// Ponto de entrada: inicializa os módulos.
import { initUI } from './ui.js';
import { initPlayer } from './player.js';
import { initSubtitleStyle, applySubtitleStyle, syncStyleControls } from './subtitles.js';
import { initCues } from './cues.js';
import { initTimeline } from './timeline.js';
import { initWhisper } from './whisper.js';
import { initExport } from './export.js';
import { initKeyboard } from './keyboard.js';
import { initViewport } from './viewport.js';
import { initPWA } from './pwa.js';
import { initClipPanel, renderClipPanel, renderMediaList, renderToolbar } from './clip-panel.js';
import { onStructureChange, onSelectionChange } from './editor.js';
import { renderCues } from './cues.js';
import { renderTimeline } from './timeline.js';

onStructureChange(renderCues);        // lista de legendas (+ timeline)
onStructureChange(renderMediaList);
onStructureChange(syncStyleControls); // desfazer/refazer pode ter mudado o estilo
onSelectionChange(renderTimeline);    // destaque de clipe/legenda
onSelectionChange(renderClipPanel);
onSelectionChange(renderToolbar);

initUI();
initViewport();
initPlayer();
initSubtitleStyle();
initCues();
initTimeline();
initWhisper();
initExport();
initKeyboard();
initPWA();
initClipPanel();
renderToolbar();
renderTimeline();
applySubtitleStyle();
