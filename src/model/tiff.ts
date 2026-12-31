// TIFF pictures, read and written here, and the preview picture that camera RAW files carry.
import type { Pixels } from './retouch';

const MAX_SIDE = 12000, MAX_PIXELS = 60_000_000;

/** Uncompressed. `cmyk` writes four printing inks by the simple formula, without a colour profile. */
export function writeTiff(p: Pixels, cmyk = false): Uint8Array<ArrayBuffer> {
  const n = p.width * p.height, size = n * 4;
  const tags: [number, number, number, number][] = [ // tag, type, count, value
    [256, 4, 1, p.width], [257, 4, 1, p.height], [258, 3, 4, 0], [259, 3, 1, 1], [262, 3, 1, cmyk ? 5 : 2], [273, 4, 1, 8],
    [277, 3, 1, 4], [278, 4, 1, p.height], [279, 4, 1, size], [284, 3, 1, 1], ...(cmyk ? [] : [[338, 3, 1, 2] as [number, number, number, number]]),
  ];
  const ifd = 8 + size, bits = ifd + 2 + tags.length * 12 + 4;
  const out = new Uint8Array(bits + 8), v = new DataView(out.buffer);
  out.set([73, 73, 42, 0]);
  v.setUint32(4, ifd, true);
  if (!cmyk) out.set(p.data, 8);
  else
    for (let i = 0; i < n; i++) {
      // Laid over white first: paper has no see-through.
      const a = p.data[i * 4 + 3] / 255;
      const rgb = [0, 1, 2].map((c) => p.data[i * 4 + c] * a + 255 * (1 - a));
      const k = 255 - Math.max(...rgb);
      rgb.forEach((c, j) => { out[8 + i * 4 + j] = k === 255 ? 0 : Math.round(((255 - c - k) * 255) / (255 - k)); });
      out[8 + i * 4 + 3] = k;
    }
  v.setUint16(ifd, tags.length, true);
  tags.forEach(([tag, type, count, value], i) => {
    const at = ifd + 2 + i * 12;
    v.setUint16(at, tag, true); v.setUint16(at + 2, type, true); v.setUint32(at + 4, count, true);
    if (tag === 258) v.setUint32(at + 8, bits, true);
    else if (type === 3) v.setUint16(at + 8, value, true);
    else v.setUint32(at + 8, value, true);
  });
  for (let i = 0; i < 4; i++) v.setUint16(bits + i * 2, 8, true);
  return out;
}

function unpack(data: Uint8Array, want: number): Uint8Array {
  const out = new Uint8Array(want);
  for (let at = 0, to = 0; at < data.length && to < want;) {
    const n = (data[at++] << 24) >> 24;
    if (n >= 0) for (let i = 0; i <= n && to < want; i++) out[to++] = data[at++];
    else if (n > -128) { const v = data[at++]; for (let i = 0; i <= -n && to < want; i++) out[to++] = v; }
  }
  return out;
}

function unlzw(data: Uint8Array, want: number): Uint8Array {
  const out = new Uint8Array(want);
  let table: number[][] = [], bits = 9, held = 0, count = 0, at = 0, to = 0, last: number[] | null = null;
  const reset = () => { table = Array.from({ length: 258 }, (_, i) => [i]); bits = 9; last = null; };
  reset();
  while (to < want) {
    while (count < bits && at < data.length) { held = ((held << 8) | data[at++]) & 0xffffff; count += 8; }
    if (count < bits) break;
    const code = (held >> (count - bits)) & ((1 << bits) - 1);
    count -= bits;
    if (code === 257) break;
    if (code === 256) { reset(); continue; }
    const entry: number[] | undefined = table[code] ?? (last ? [...(last as number[]), (last as number[])[0]] : undefined);
    if (!entry) break;
    for (let i = 0; i < entry.length && to < want; i++) out[to++] = entry[i];
    if (last) table.push([...(last as number[]), entry[0]]);
    last = entry;
    if (table.length >= (1 << bits) - 1 && bits < 12) bits++;
  }
  return out;
}

/** The first picture in a TIFF: 8 bits a channel, grey, RGB or CMYK, plain, PackBits or LZW. */
export function readTiff(bytes: Uint8Array): Pixels {
  const fail = (): never => { throw new Error('This kind of TIFF cannot be read here.'); };
  const le = bytes[0] === 73 && bytes[1] === 73;
  if (bytes.length < 8 || (!le && !(bytes[0] === 77 && bytes[1] === 77))) fail();
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const tags = new Map<number, number[]>();
  const ifd = v.getUint32(4, le);
  if (v.getUint16(2, le) !== 42 || ifd + 2 > bytes.length) fail();
  for (let i = 0, n = v.getUint16(ifd, le); i < n && ifd + 14 + i * 12 <= bytes.length; i++) {
    const at = ifd + 2 + i * 12, type = v.getUint16(at + 2, le), count = v.getUint32(at + 4, le);
    if ((type !== 3 && type !== 4) || count > 100_000) continue;
    const size = type === 3 ? 2 : 4;
    const from = count * size <= 4 ? at + 8 : v.getUint32(at + 8, le);
    if (from + count * size > bytes.length) continue;
    tags.set(v.getUint16(at, le), Array.from({ length: count }, (_, j) => (size === 2 ? v.getUint16(from + j * 2, le) : v.getUint32(from + j * 4, le))));
  }
  const one = (tag: number, or: number) => tags.get(tag)?.[0] ?? or;
  const width = one(256, 0), height = one(257, 0), kind = one(262, 2), per = one(277, 1), packing = one(259, 1);
  if (!width || !height || width > MAX_SIDE || height > MAX_SIDE || width * height > MAX_PIXELS) fail();
  if (one(258, 1) !== 8 || one(284, 1) !== 1 || ![0, 1, 2, 5].includes(kind) || ![1, 5, 32773].includes(packing) || per > 5) fail();
  const offsets = tags.get(273) ?? fail(), lengths = tags.get(279) ?? fail(), rows = Math.min(one(278, height), height);
  const raw = new Uint8Array(width * height * per);
  offsets.forEach((from, s) => {
    const start = s * rows * width * per, want = Math.min(rows * width * per, raw.length - start);
    if (want <= 0) return;
    const strip = bytes.subarray(from, from + lengths[s]);
    raw.set(packing === 1 ? strip.subarray(0, want) : packing === 5 ? unlzw(strip, want) : unpack(strip, want), start);
  });
  // Each value may be stored as its difference from the one before.
  if (one(317, 1) === 2) for (let y = 0; y < height; y++) for (let x = per; x < width * per; x++) { const i = y * width * per + x; raw[i] += raw[i - per]; }
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    const s = i * per, d = i * 4;
    if (kind < 2) { const g = kind ? raw[s] : 255 - raw[s]; data.set([g, g, g, per > 1 ? raw[s + 1] : 255], d); }
    else if (kind === 2) data.set([raw[s], raw[s + 1], raw[s + 2], per > 3 ? raw[s + 3] : 255], d);
    else { const k = 1 - raw[s + 3] / 255; data.set([(255 - raw[s]) * k, (255 - raw[s + 1]) * k, (255 - raw[s + 2]) * k, 255], d); }
  }
  return { data, width, height };
}

/** The largest JPEG carried inside a file: camera RAW files keep a finished preview this way. */
export function rawPreview(bytes: Uint8Array): Uint8Array | null {
  let best: Uint8Array | null = null;
  for (let start = 0; start + 4 < bytes.length; start++) {
    if (bytes[start] !== 0xff || bytes[start + 1] !== 0xd8 || bytes[start + 2] !== 0xff) continue;
    let at = start + 2;
    // Step over the headers, then run through the picture data to its end mark.
    while (at + 4 < bytes.length && bytes[at] === 0xff && bytes[at + 1] !== 0xda) at += 2 + ((bytes[at + 2] << 8) | bytes[at + 3]);
    if (bytes[at] !== 0xff || bytes[at + 1] !== 0xda) continue;
    for (at += 2; at + 1 < bytes.length; at++) if (bytes[at] === 0xff && bytes[at + 1] === 0xd9) break;
    if (at + 1 >= bytes.length) continue;
    if (!best || at + 2 - start > best.length) best = bytes.subarray(start, at + 2);
    start = at + 1;
  }
  return best;
}
