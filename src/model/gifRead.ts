// Takes a GIF apart into whole pictures, so it works in browsers that have no decoder to offer.

const MOST_PIXELS = 16e6;

/** The LZW stream of one picture, as indexes into its colour table. */
function unpack(data: Uint8Array, minSize: number, count: number): Uint8Array {
  const out = new Uint8Array(count);
  const clear = 1 << minSize, end = clear + 1;
  const prefix = new Int32Array(4096), suffix = new Uint8Array(4096), stack = new Uint8Array(4097);
  let size = minSize + 1, next = end + 1, old = -1, first = 0, bits = 0, held = 0, at = 0;
  for (let i = 0; i < clear; i++) suffix[i] = i;
  for (let read = 0; at < count;) {
    while (held < size) {
      if (read >= data.length) return out;
      bits |= data[read++] << held;
      held += 8;
    }
    const code = bits & ((1 << size) - 1);
    bits >>>= size;
    held -= size;
    if (code === clear) { size = minSize + 1; next = end + 1; old = -1; continue; }
    if (code === end || code > next) break;
    let top = 0, c = code;
    // A code not yet in the table is the last string plus its own first letter.
    if (code === next) { if (old < 0) break; stack[top++] = first; c = old; }
    while (c >= clear && top < 4096) { stack[top++] = suffix[c]; c = prefix[c]; }
    first = suffix[c];
    stack[top++] = first;
    while (top && at < count) out[at++] = stack[--top];
    if (old >= 0 && next < 4096) {
      prefix[next] = old;
      suffix[next] = first;
      next++;
      if (next === 1 << size && size < 12) size++;
    }
    old = code;
  }
  return out;
}

/** Calls `take` with each finished picture, up to `most`, and counts them all. The array is reused between calls. */
export function decodeGif(bytes: Uint8Array, most: number, take: (rgba: Uint8ClampedArray, width: number, height: number) => void): { width: number; height: number; total: number } {
  if (bytes.length < 13 || !String.fromCharCode(...bytes.subarray(0, 6)).startsWith('GIF8')) throw new Error('That is not a GIF file.');
  const word = (i: number) => bytes[i] | (bytes[i + 1] << 8);
  const width = word(6), height = word(8);
  if (!width || !height || width * height > MOST_PIXELS) throw new Error('That GIF is too large to take apart.');
  let at = 13;
  const table = (flags: number) => {
    const length = 3 * (2 << (flags & 7)), t = bytes.subarray(at, at + length);
    at += length;
    return t;
  };
  const shared = bytes[10] & 0x80 ? table(bytes[10]) : null;
  const blocks = () => {
    const parts: Uint8Array[] = [];
    while (at < bytes.length && bytes[at]) { parts.push(bytes.subarray(at + 1, at + 1 + bytes[at])); at += bytes[at] + 1; }
    at++;
    const joined = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
    parts.reduce((n, p) => { joined.set(p, n); return n + p.length; }, 0);
    return joined;
  };
  const screen = new Uint8ClampedArray(width * height * 4);
  let total = 0, clear = -1, disposal = 0;
  while (at < bytes.length) {
    const kind = bytes[at++];
    if (kind === 0x3b) break;
    if (kind === 0x21) {
      const label = bytes[at++];
      if (label === 0xf9 && bytes[at] === 4) { disposal = (bytes[at + 1] >> 2) & 7; clear = bytes[at + 1] & 1 ? bytes[at + 4] : -1; }
      blocks();
      continue;
    }
    if (kind !== 0x2c) break;
    const left = word(at), top = word(at + 2), w = word(at + 4), h = word(at + 6), flags = bytes[at + 8];
    at += 9;
    const colours = flags & 0x80 ? table(flags) : shared;
    const minSize = bytes[at++];
    const data = blocks();
    total++;
    // Past the limit the pictures are only counted.
    if (total <= most && colours && w && h && w * h <= MOST_PIXELS && minSize >= 2 && minSize <= 8) {
      const pixels = unpack(data, minSize, w * h);
      const before = disposal === 3 ? screen.slice() : null;
      const rows = flags & 0x40
        ? [[0, 8], [4, 8], [2, 4], [1, 2]].flatMap(([from, step]) => Array.from({ length: Math.max(0, Math.ceil((h - from) / step)) }, (_, i) => from + i * step))
        : Array.from({ length: h }, (_, i) => i);
      rows.forEach((y, row) => {
        if (top + y >= height) return;
        for (let x = 0; x < w && left + x < width; x++) {
          const c = pixels[row * w + x];
          if (c === clear) continue;
          const o = ((top + y) * width + left + x) * 4;
          screen[o] = colours[c * 3]; screen[o + 1] = colours[c * 3 + 1]; screen[o + 2] = colours[c * 3 + 2]; screen[o + 3] = 255;
        }
      });
      take(screen, width, height);
      if (before) screen.set(before);
      else if (disposal === 2) for (let y = top; y < Math.min(height, top + h); y++) screen.fill(0, (y * width + left) * 4, (y * width + Math.min(width, left + w)) * 4);
    }
    disposal = 0;
    clear = -1;
  }
  return { width, height, total };
}
