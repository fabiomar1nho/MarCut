// Grafo de áudio compartilhado entre pré-visualização e exportação:
//   <video>/<audio> -> ganho do clipe -> bus -> monitor -> alto-falantes
//                                          \-> destino de gravação (MediaRecorder)
// Criado sob demanda (ao tocar/exportar, com gesto do usuário). Antes disso o áudio é nativo.
let g = null;

export const getGraph = () => g;

export function createGraph() {
  if (g) return g;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  const ctx = new AC();
  const bus = ctx.createGain();
  const monitor = ctx.createGain();                 // 0 durante a exportação (não toca no alto-falante)
  const dest = ctx.createMediaStreamDestination();  // vai para o arquivo
  bus.connect(monitor).connect(ctx.destination);
  bus.connect(dest);
  g = { ctx, bus, monitor, dest, nodes: new Map() };
  return g;
}

// Cada elemento só pode virar fonte uma vez; o registro é idempotente.
export function registerElement(el) {
  if (!g || g.nodes.has(el)) return;
  const src = g.ctx.createMediaElementSource(el);
  const gain = g.ctx.createGain();
  src.connect(gain).connect(g.bus);
  g.nodes.set(el, { gain, value: 1 });
}

export function setGain(el, v) {
  const n = g?.nodes.get(el);
  if (!n) { el.volume = Math.min(1, Math.max(0, v)); return; } // sem grafo: volume nativo (até 100%)
  if (Math.abs(n.value - v) < 1e-4) return;
  n.value = v;
  n.gain.gain.setTargetAtTime(v, g.ctx.currentTime, 0.012); // suave, sem estalo
}
