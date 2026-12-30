// MediaRecorder grava WebM sem o campo Duration (players mostram "--:--" e não deixam pular).
// Insere Duration dentro do elemento Info, no início do arquivo, sem recarregar o vídeo inteiro.
const ID_INFO = 0x1549A966, ID_SEGMENT = 0x18538067, ID_DURATION = 0x4489, ID_TSCALE = 0x2AD7B1;

function readId(b, p) {
  let len = 1, mask = 0x80;
  while (len <= 4 && !(b[p] & mask)) { len++; mask >>= 1; }
  if (len > 4) return null;
  let v = 0;
  for (let i = 0; i < len; i++) v = v * 256 + b[p + i];
  return { id: v, len };
}

function readSize(b, p) {
  let len = 1, mask = 0x80;
  while (len <= 8 && !(b[p] & mask)) { len++; mask >>= 1; }
  if (len > 8) return null;
  let v = b[p] & (mask - 1), allOnes = (b[p] & (mask - 1)) === mask - 1;
  for (let i = 1; i < len; i++) { v = v * 256 + b[p + i]; if (b[p + i] !== 0xFF) allOnes = false; }
  return { size: allOnes ? -1 : v, len }; // -1 = tamanho desconhecido
}

function encodeSize(n) {
  let len = 1;
  while (len < 8 && n >= Math.pow(2, 7 * len) - 1) len++;
  const out = new Uint8Array(len);
  let v = n;
  for (let i = len - 1; i >= 0; i--) { out[i] = v % 256; v = Math.floor(v / 256); }
  out[0] |= 0x80 >> (len - 1);
  return out;
}

const idBytes = (id, len) => { const o = new Uint8Array(len); for (let i = len - 1, v = id; i >= 0; i--, v = Math.floor(v / 256)) o[i] = v % 256; return o; };

export async function fixWebmDuration(blob, durationMs) {
  try {
    const head = new Uint8Array(await blob.slice(0, 65536).arrayBuffer());
    let p = 0;
    // Cabeçalho EBML
    let e = readId(head, p), s = readSize(head, p + e.len);
    p += e.len + s.len + s.size;
    // Segment (entra nos filhos)
    e = readId(head, p);
    if (e.id !== ID_SEGMENT) return blob;
    const segSizePos = p + e.len;
    const seg = readSize(head, segSizePos);
    p += e.len + seg.len;

    // Procura Info entre os filhos do Segment
    let info = null;
    while (p < head.length - 12) {
      e = readId(head, p);
      if (!e) return blob;
      s = readSize(head, p + e.len);
      if (!s || s.size < 0) return blob;
      if (e.id === ID_INFO) { info = { start: p, idLen: e.len, sizeLen: s.len, size: s.size }; break; }
      p += e.len + s.len + s.size;
    }
    if (!info || info.start + info.idLen + info.sizeLen + info.size > head.length) return blob;

    const payloadStart = info.start + info.idLen + info.sizeLen;
    const payload = head.slice(payloadStart, payloadStart + info.size);

    // Já tem Duration? Descobre também o TimecodeScale (padrão 1.000.000 ns).
    let scale = 1000000, q = 0;
    while (q < payload.length) {
      const ce = readId(payload, q), cs = readSize(payload, q + ce.len);
      if (ce.id === ID_DURATION) return blob;
      if (ce.id === ID_TSCALE) { scale = 0; for (let i = 0; i < cs.size; i++) scale = scale * 256 + payload[q + ce.len + cs.len + i]; }
      q += ce.len + cs.len + cs.size;
    }

    const dur = new Uint8Array(8);
    new DataView(dur.buffer).setFloat64(0, (durationMs * 1e6) / scale, false);
    const add = new Uint8Array([0x44, 0x89, 0x88, ...dur]);
    const newPayload = new Uint8Array(payload.length + add.length);
    newPayload.set(payload); newPayload.set(add, payload.length);
    const newSize = encodeSize(newPayload.length);
    const infoEl = new Uint8Array(info.idLen + newSize.length + newPayload.length);
    infoEl.set(idBytes(ID_INFO, info.idLen));
    infoEl.set(newSize, info.idLen);
    infoEl.set(newPayload, info.idLen + newSize.length);

    const before = head.slice(0, info.start);
    const delta = infoEl.length - (info.idLen + info.sizeLen + info.size);
    // Se o Segment tem tamanho conhecido, precisa crescer o mesmo tanto.
    if (seg.size >= 0) {
      const ns = encodeSize(seg.size + delta);
      if (ns.length !== seg.len) return blob;
      before.set(ns, segSizePos);
    }
    return new Blob([before, infoEl, blob.slice(info.start + info.idLen + info.sizeLen + info.size)], { type: blob.type });
  } catch (_) {
    return blob;
  }
}
