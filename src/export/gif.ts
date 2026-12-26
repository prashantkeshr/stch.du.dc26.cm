// An animated GIF encoder: one shared palette of 256 colours, standard LZW.
function lzw(pixels: Uint8Array): number[] {
  const out: number[] = [];
  let buffer = 0, bits = 0, size = 9, next = 258;
  let table = new Map<number, number>();
  const write = (code: number) => {
    buffer |= code << bits;
    bits += size;
    while (bits >= 8) { out.push(buffer & 255); buffer >>= 8; bits -= 8; }
  };
  write(256);
  let run = pixels[0];
  for (let i = 1; i < pixels.length; i++) {
    const key = (run << 8) | pixels[i];
    const code = table.get(key);
    if (code !== undefined) { run = code; continue; }
    write(run);
    if (next < 4096) {
      table.set(key, next++);
      if (next > 1 << size && size < 12) size++;
    } else {
      write(256);
      table = new Map();
      next = 258;
      size = 9;
    }
    run = pixels[i];
  }
  write(run);
  write(257);
  if (bits) out.push(buffer & 255);
  return out;
}

/** The 256 commonest colours across all frames, and the nearest of them for any colour. */
function palette(frames: Uint8ClampedArray[]) {
  const count = new Map<number, number>();
  const key = (d: Uint8ClampedArray, i: number) => ((d[i] >> 3) << 10) | ((d[i + 1] >> 3) << 5) | (d[i + 2] >> 3);
  for (const d of frames) for (let i = 0; i < d.length; i += 4) { const k = key(d, i); count.set(k, (count.get(k) ?? 0) + 1); }
  const wide = (v: number) => (v << 3) | (v >> 2);
  const rgb = (k: number) => [wide(k >> 10), wide((k >> 5) & 31), wide(k & 31)];
  let colours = [...count].sort((a, b) => b[1] - a[1]).map(([k]) => rgb(k));
  // Too many to keep: an even cube covers the rare ones, the commonest keep their exact shade.
  if (colours.length > 256) {
    const cube = Array.from({ length: 125 }, (_, i) => [Math.round((Math.floor(i / 25) * 255) / 4), Math.round(((Math.floor(i / 5) % 5) * 255) / 4), Math.round(((i % 5) * 255) / 4)]);
    colours = [...colours.slice(0, 131), ...cube];
  }
  const near = new Map<number, number>();
  const index = (d: Uint8ClampedArray, i: number) => {
    const k = key(d, i);
    let found = near.get(k);
    if (found === undefined) {
      const [r, g, b] = rgb(k);
      let best = Infinity;
      colours.forEach((c, n) => { const e = (c[0] - r) ** 2 + (c[1] - g) ** 2 + (c[2] - b) ** 2; if (e < best) { best = e; found = n; } });
      near.set(k, found!);
    }
    return found!;
  };
  return { colours, index };
}

export function encodeGif(frames: Uint8ClampedArray[], w: number, h: number, delayMs: number): Uint8Array {
  const { colours, index } = palette(frames);
  const out: number[] = [];
  const word = (n: number) => out.push(n & 255, (n >> 8) & 255);
  const text = (s: string) => { for (const c of s) out.push(c.charCodeAt(0)); };
  text('GIF89a');
  word(w);
  word(h);
  out.push(0xf7, 0, 0);
  for (let i = 0; i < 256; i++) out.push(...(colours[i] ?? [0, 0, 0]));
  out.push(0x21, 0xff, 11);
  text('NETSCAPE2.0');
  out.push(3, 1, 0, 0, 0);
  for (const d of frames) {
    out.push(0x21, 0xf9, 4, 0);
    word(Math.round(delayMs / 10));
    out.push(0, 0, 0x2c);
    word(0); word(0); word(w); word(h);
    out.push(0, 8);
    const pixels = new Uint8Array(w * h);
    for (let p = 0; p < pixels.length; p++) pixels[p] = index(d, p * 4);
    const data = lzw(pixels);
    for (let i = 0; i < data.length; i += 255) {
      const block = data.slice(i, i + 255);
      out.push(block.length, ...block);
    }
    out.push(0);
  }
  out.push(0x3b);
  return Uint8Array.from(out);
}
