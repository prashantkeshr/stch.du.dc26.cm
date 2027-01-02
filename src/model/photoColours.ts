const hex = (r: number, g: number, b: number) => `#${[r, g, b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;

/** The main colours of a picture, most used first. Each is the average of the pixels that share a coarse shade. */
export function coloursOf(data: Uint8ClampedArray, count = 6): string[] {
  const shades = new Map<number, { n: number; r: number; g: number; b: number }>();
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 128) continue;
    const key = ((data[i] >> 4) << 8) | ((data[i + 1] >> 4) << 4) | (data[i + 2] >> 4);
    const s = shades.get(key) ?? { n: 0, r: 0, g: 0, b: 0 };
    s.n++; s.r += data[i]; s.g += data[i + 1]; s.b += data[i + 2];
    shades.set(key, s);
  }
  const picked: [number, number, number][] = [];
  for (const s of [...shades.values()].sort((a, b) => b.n - a.n)) {
    const c: [number, number, number] = [s.r / s.n, s.g / s.n, s.b / s.n];
    // Shades too close to one already taken add nothing.
    if (picked.some((p) => Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2]) < 40)) continue;
    picked.push(c);
    if (picked.length === count) break;
  }
  return picked.map((c) => hex(...c));
}
