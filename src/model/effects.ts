// Picture effects worked out pixel by pixel. Strength runs 0 to 100; alpha is never changed.

type Fx = (d: Uint8ClampedArray, w: number, h: number, k: number) => void;

const luma = (d: Uint8ClampedArray, i: number) => d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114;
const clamp = (v: number, max: number) => Math.max(0, Math.min(max, v));
/** Moves every pixel towards what `f` gives it, by `k`. */
function each(d: Uint8ClampedArray, k: number, f: (i: number) => number[]) {
  for (let i = 0; i < d.length; i += 4) {
    const to = f(i);
    for (let c = 0; c < 3; c++) d[i + c] = d[i + c] + (to[c] - d[i + c]) * k;
  }
}
/** The average of the pixels at the given offsets, edges repeated. */
function sample(src: Uint8ClampedArray, w: number, h: number, points: [number, number][]) {
  const sum = [0, 0, 0];
  for (const [x, y] of points) {
    const i = (clamp(Math.round(y), h - 1) * w + clamp(Math.round(x), w - 1)) * 4;
    for (let c = 0; c < 3; c++) sum[c] += src[i + c];
  }
  return sum.map((v) => v / points.length);
}
/** Box blur, across then down, in one pass each however wide it is. */
function blur(src: Uint8ClampedArray, w: number, h: number, r: number): Uint8ClampedArray {
  let from = src;
  for (const [step, along, lines, length] of [[1, w, h, w], [w, 1, w, h]] as const) {
    const out = new Uint8ClampedArray(from);
    for (let line = 0; line < lines; line++)
      for (let c = 0; c < 3; c++) {
        const at = (n: number) => from[(line * along + clamp(n, length - 1) * step) * 4 + c];
        let sum = 0;
        for (let n = -r; n <= r; n++) sum += at(n);
        for (let n = 0; n < length; n++) {
          out[(line * along + n * step) * 4 + c] = sum / (2 * r + 1);
          sum += at(n + r + 1) - at(n - r);
        }
      }
    from = out;
  }
  return from;
}
/** A size that looks the same on small and large pictures. */
const scaled = (w: number, h: number, k: number, part: number) => Math.max(1, Math.round((Math.max(w, h) / part) * k));
const at = (i: number, w: number): [number, number] => [(i / 4) % w, Math.floor(i / 4 / w)];
const ramp = (stops: number[][]): Fx => (d, _w, _h, k) => each(d, k, (i) => {
  const t = (luma(d, i) / 255) * (stops.length - 1), a = Math.min(stops.length - 2, Math.floor(t));
  return stops[a].map((v, c) => v + (stops[a + 1][c] - v) * (t - a));
});

const RUN: Record<string, Fx> = {
  pixelate: (d, w, h, k) => {
    const size = Math.max(2, scaled(w, h, k, 30)), src = d.slice();
    const cells = new Map<number, number[]>();
    each(d, 1, (i) => {
      const [x, y] = at(i, w), cx = x - (x % size), cy = y - (y % size), key = cy * w + cx;
      let v = cells.get(key);
      if (!v) {
        const points: [number, number][] = [];
        for (let dy = 0; dy < size; dy++) for (let dx = 0; dx < size; dx++) points.push([cx + dx, cy + dy]);
        cells.set(key, (v = sample(src, w, h, points)));
      }
      return v;
    });
  },
  posterise: (d, _w, _h, k) => {
    const levels = Math.round(2 + (1 - k) * 14), step = 255 / (levels - 1);
    each(d, 1, (i) => [0, 1, 2].map((c) => Math.round(d[i + c] / step) * step));
  },
  threshold: (d, _w, _h, k) => each(d, k, (i) => (luma(d, i) > 127 ? [255, 255, 255] : [0, 0, 0])),
  emboss: (d, w, h, k) => {
    const src = d.slice();
    each(d, k, (i) => {
      const [x, y] = at(i, w), a = sample(src, w, h, [[x - 1, y - 1]]), b = sample(src, w, h, [[x + 1, y + 1]]);
      const v = 128 + (b[0] - a[0] + b[1] - a[1] + b[2] - a[2]) / 3;
      return [v, v, v];
    });
  },
  edges: (d, w, h, k) => {
    const src = d.slice();
    const grey = (x: number, y: number) => { const [r, g, b] = sample(src, w, h, [[x, y]]); return r * 0.299 + g * 0.587 + b * 0.114; };
    each(d, k, (i) => {
      const [x, y] = at(i, w);
      const v = 255 - Math.hypot(grey(x + 1, y) - grey(x - 1, y), grey(x, y + 1) - grey(x, y - 1));
      return [v, v, v];
    });
  },
  halftone: (d, w, h, k) => {
    const size = Math.max(3, scaled(w, h, 1, 110)), src = d.slice();
    each(d, k, (i) => {
      const [x, y] = at(i, w), cx = x - (x % size) + (size - 1) / 2, cy = y - (y % size) + (size - 1) / 2;
      const dark = 1 - sample(src, w, h, [[cx, cy]]).reduce((a, v) => a + v, 0) / 765;
      return Math.hypot(x - cx, y - cy) <= dark * size * 0.72 ? [25, 25, 30] : [250, 248, 244];
    });
  },
  glitch: (d, w, h, k) => {
    const shift = scaled(w, h, k, 40), src = d.slice();
    each(d, 1, (i) => {
      const [x, y] = at(i, w), band = Math.floor(y / Math.max(1, h / 12)) % 3 === 1 ? shift : 0;
      return [sample(src, w, h, [[x - shift - band, y]])[0], sample(src, w, h, [[x - band, y]])[1], sample(src, w, h, [[x + shift - band, y]])[2]];
    });
  },
  motion: (d, w, h, k) => {
    const r = scaled(w, h, k, 40), src = d.slice();
    each(d, 1, (i) => { const [x, y] = at(i, w); return sample(src, w, h, Array.from({ length: 2 * r + 1 }, (_, n): [number, number] => [x + n - r, y])); });
  },
  zoom: (d, w, h, k) => {
    const src = d.slice(), cx = (w - 1) / 2, cy = (h - 1) / 2;
    each(d, 1, (i) => {
      const [x, y] = at(i, w);
      return sample(src, w, h, Array.from({ length: 12 }, (_, n): [number, number] => { const s = 1 - (k * 0.35 * n) / 11; return [cx + (x - cx) * s, cy + (y - cy) * s]; }));
    });
  },
  tiltshift: (d, w, h, k) => {
    const soft = blur(d.slice(), w, h, scaled(w, h, k, 80));
    for (let i = 0; i < d.length; i += 4) {
      const [, y] = at(i, w);
      const far = clamp((Math.abs(y - (h - 1) / 2) / h - 0.12) / 0.25, 1);
      for (let c = 0; c < 3; c++) d[i + c] = d[i + c] + (soft[i + c] - d[i + c]) * far;
    }
  },
  glow: (d, w, h, k) => {
    const soft = blur(d.slice(), w, h, scaled(w, h, k, 60));
    // Screen the soft copy over the sharp one.
    each(d, k, (i) => [0, 1, 2].map((c) => 255 - ((255 - d[i + c]) * (255 - soft[i + c])) / 255));
  },
  soft: (d, w, h, k) => {
    const soft = blur(d.slice(), w, h, scaled(w, h, k, 120));
    each(d, 1, (i) => [soft[i], soft[i + 1], soft[i + 2]]);
  },
  film: (d, _w, _h, k) => each(d, k, (i) => {
    const l = luma(d, i);
    return [0, 1, 2].map((c) => 30 + (d[i + c] * 0.65 + l * 0.35) * 0.82 + [10, 2, -10][c]);
  }),
  cross: (d, _w, _h, k) => each(d, k, (i) => {
    const s = (v: number) => 255 * (v / 255) ** 2 * (3 - 2 * (v / 255));
    return [s(d[i]) * 1.06, s(d[i + 1]), d[i + 2] * 0.7 + 40];
  }),
  noir: (d, _w, _h, k) => each(d, k, (i) => { const v = (luma(d, i) - 128) * 1.5 + 118; return [v, v, v]; }),
  solarise: (d, _w, _h, k) => each(d, k, (i) => [0, 1, 2].map((c) => (d[i + c] > 127 ? 255 - d[i + c] : d[i + c]))),
  sunset: ramp([[45, 20, 80], [225, 80, 90], [255, 220, 140]]),
  ocean: ramp([[5, 25, 55], [20, 130, 150], [225, 250, 240]]),
};

export const EFFECTS: [string, string][] = [
  ['pixelate', 'Pixelate'], ['posterise', 'Posterise'], ['threshold', 'Threshold'], ['halftone', 'Halftone'], ['emboss', 'Emboss'], ['edges', 'Line art'],
  ['glitch', 'Glitch'], ['motion', 'Motion blur'], ['zoom', 'Zoom blur'], ['tiltshift', 'Tilt-shift'], ['soft', 'Soft focus'], ['glow', 'Glow'],
  ['film', 'Faded film'], ['cross', 'Cross process'], ['noir', 'Noir'], ['solarise', 'Solarise'], ['sunset', 'Sunset map'], ['ocean', 'Ocean map'],
];

export function applyEffect(d: Uint8ClampedArray, w: number, h: number, effect: string, amount: number): void {
  if (amount > 0) RUN[effect]?.(d, w, h, Math.min(1, amount / 100));
}

export interface CurvePoint { x: number; y: number }

/** A smooth curve through black, the points and white that never doubles back between them. */
export function curveTable(points: CurvePoint[]): Uint8ClampedArray {
  const inner = [...points].filter((p) => p.x > 0 && p.x < 255).sort((a, b) => a.x - b.x);
  const ends = { low: points.find((p) => p.x <= 0)?.y ?? 0, high: points.find((p) => p.x >= 255)?.y ?? 255 };
  const p = [{ x: 0, y: ends.low }, ...inner.filter((q, i) => i === 0 || q.x !== inner[i - 1].x), { x: 255, y: ends.high }];
  const slope = p.slice(1).map((q, i) => (q.y - p[i].y) / (q.x - p[i].x));
  const tangent = p.map((_, i) => {
    const a = slope[i - 1] ?? slope[i], b = slope[i] ?? a;
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  });
  return Uint8ClampedArray.from({ length: 256 }, (_, x) => {
    const i = Math.max(0, p.findIndex((q) => q.x >= x) - 1), a = p[i], b = p[i + 1];
    const span = b.x - a.x, t = (x - a.x) / span, t2 = t * t, t3 = t2 * t;
    return Math.round((2 * t3 - 3 * t2 + 1) * a.y + (t3 - 2 * t2 + t) * span * tangent[i] + (-2 * t3 + 3 * t2) * b.y + (t3 - t2) * span * tangent[i + 1]);
  });
}
