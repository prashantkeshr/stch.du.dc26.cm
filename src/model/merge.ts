// Joining several pictures: side by side views, different focus, different exposure.
import type { Pixels } from './retouch';

const blank = (width: number, height: number): Pixels => ({ data: new Uint8ClampedArray(width * height * 4), width, height });
const grey = (p: Pixels) => {
  const g = new Float32Array(p.width * p.height);
  for (let i = 0; i < g.length; i++) g[i] = p.data[i * 4] * 0.299 + p.data[i * 4 + 1] * 0.587 + p.data[i * 4 + 2] * 0.114;
  return g;
};

const shrink = (p: Pixels, f: number): Pixels => {
  if (f <= 1) return p;
  const out = blank(Math.floor(p.width / f), Math.floor(p.height / f));
  for (let y = 0; y < out.height; y++) for (let x = 0; x < out.width; x++) out.data.set(p.data.subarray((y * f * p.width + x * f) * 4, (y * f * p.width + x * f) * 4 + 4), (y * out.width + x) * 4);
  return out;
};

/** How far right (and up or down) the second view sits from the first: found small, then refined. */
function offset(a: Pixels, b: Pixels): { dx: number; dy: number } {
  const full = { a: grey(a), b: grey(b) };
  const f = Math.max(1, Math.ceil(a.width / 200));
  const sa = shrink(a, f), sb = shrink(b, f), small = { a: grey(sa), b: grey(sb) };
  const score = (ga: Float32Array, gb: Float32Array, p: Pixels, q: Pixels, dx: number, dy: number, step: number) => {
    let sum = 0, n = 0;
    for (let y = Math.max(0, dy); y < Math.min(p.height, q.height + dy); y += step)
      for (let x = Math.max(0, dx); x < Math.min(p.width, q.width + dx); x += step) {
        sum += Math.abs(ga[y * p.width + x] - gb[(y - dy) * q.width + x - dx]);
        n++;
      }
    return n > 16 ? sum / n : Infinity;
  };
  let best = { dx: sa.width, dy: 0 }, low = Infinity;
  const tallest = Math.max(1, Math.round(Math.min(sa.height, sb.height) / 8));
  for (let dx = Math.round(sa.width * 0.05); dx <= sa.width * 0.92; dx++)
    for (let dy = -tallest; dy <= tallest; dy++) {
      const s = score(small.a, small.b, sa, sb, dx, dy, 1);
      if (s < low) { low = s; best = { dx, dy }; }
    }
  if (f === 1) return best;
  const near = { dx: best.dx * f, dy: best.dy * f };
  low = Infinity;
  for (let dx = near.dx - f; dx <= near.dx + f; dx++)
    for (let dy = near.dy - f; dy <= near.dy + f; dy++) {
      const s = score(full.a, full.b, a, b, dx, dy, 3);
      if (s < low) { low = s; best = { dx, dy }; }
    }
  return best;
}

/** Views taken left to right, overlapping; joins are blended across the overlap. */
export function panorama(list: Pixels[]): Pixels {
  return list.slice(1).reduce((made, next) => {
    const { dx, dy } = offset(made, next);
    const top = Math.min(0, dy), width = Math.max(made.width, dx + next.width), height = Math.max(made.height, dy + next.height) - top;
    const out = blank(width, height);
    for (let y = 0; y < made.height; y++) out.data.set(made.data.subarray(y * made.width * 4, (y + 1) * made.width * 4), (y - top) * width * 4);
    const overlap = Math.max(1, made.width - dx);
    for (let y = 0; y < next.height; y++)
      for (let x = 0; x < next.width; x++) {
        const to = ((y + dy - top) * width + x + dx) * 4, from = (y * next.width + x) * 4;
        const k = out.data[to + 3] ? Math.min(1, x / overlap) : 1;
        for (let c = 0; c < 4; c++) out.data[to + c] += (next.data[from + c] - out.data[to + c]) * k;
      }
    return out;
  }, list[0]);
}

/** Same scene focused at different distances: each pixel from the sharpest. */
export function focusStack(list: Pixels[]): Pixels {
  const { width, height } = list[0];
  const out = blank(width, height), best = new Float32Array(width * height).fill(-1);
  for (const p of list) {
    const g = grey(p), edge = new Float32Array(g.length);
    for (let y = 1; y < height - 1; y++)
      for (let x = 1; x < width - 1; x++) { const i = y * width + x; edge[i] = Math.abs(4 * g[i] - g[i - 1] - g[i + 1] - g[i - width] - g[i + width]); }
    for (let i = 0; i < g.length; i++) {
      let sum = 0;
      for (const d of [-width - 1, -width, -width + 1, -1, 0, 1, width - 1, width, width + 1]) sum += edge[i + d] ?? 0;
      if (sum > best[i]) { best[i] = sum; out.data.set(p.data.subarray(i * 4, i * 4 + 4), i * 4); }
    }
  }
  return out;
}

/** Same scene at different exposures: each pixel leans to the pictures that show it in the middle tones. */
export function exposureFuse(list: Pixels[]): Pixels {
  const { width, height } = list[0];
  const out = blank(width, height), greys = list.map(grey);
  for (let i = 0; i < width * height; i++) {
    const weights = greys.map((g) => Math.exp(-((g[i] / 255 - 0.5) ** 2) / 0.08) + 1e-6);
    const total = weights.reduce((a, b) => a + b, 0);
    for (let c = 0; c < 4; c++) out.data[i * 4 + c] = list.reduce((sum, p, n) => sum + p.data[i * 4 + c] * weights[n], 0) / total;
  }
  return out;
}
