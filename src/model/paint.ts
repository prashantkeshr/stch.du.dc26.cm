// The maths for painting on a layer of pixels: sizing, where the pointer lands, and the smudge and blend brushes.
import { center, rotate } from './geometry';
import type { Obj, Point } from './types';
import type { Pixels } from './retouch';
import type { Stamp } from './brushes';

export const MAX_PAINT = 2048;

export function paintSize(width: number, height: number): { width: number; height: number } {
  const k = Math.min(2, MAX_PAINT / Math.max(width, height, 1));
  return { width: Math.max(1, Math.round(width * k)), height: Math.max(1, Math.round(height * k)) };
}

/** Where a point on the board falls on the layer's picture. */
export function toPixel(o: Obj, size: { width: number; height: number }, world: Point): Point {
  const p = o.rotation ? rotate(world, center(o), -o.rotation) : world;
  let u = (p.x - o.x) / (o.width || 1), v = (p.y - o.y) / (o.height || 1);
  if (o.flipX) u = 1 - u;
  if (o.flipY) v = 1 - v;
  const k = o.crop ?? { x: 0, y: 0, w: 1, h: 1 };
  return { x: (k.x + u * k.w) * size.width, y: (k.y + v * k.h) * size.height };
}

/** The part of the layer's picture that shows, in whole pixels. */
export function cropFrame(o: Obj, size: { width: number; height: number }): { x: number; y: number; width: number; height: number } {
  const k = o.crop ?? { x: 0, y: 0, w: 1, h: 1 };
  const x = Math.round(k.x * size.width), y = Math.round(k.y * size.height);
  return { x, y, width: Math.max(1, Math.min(size.width - x, Math.round(k.w * size.width))), height: Math.max(1, Math.min(size.height - y, Math.round(k.h * size.height))) };
}

/** Evenly spaced brush touches from one point to the next; `rest` is the distance already covered since the last. */
export function stamps(from: Point, to: Point, spacing: number, rest: number): { points: Point[]; rest: number } {
  const long = Math.hypot(to.x - from.x, to.y - from.y), points: Point[] = [];
  let at = spacing - rest;
  for (; at <= long + 1e-6; at += spacing) {
    const t = long ? at / long : 0;
    points.push({ x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t });
  }
  return { points, rest: long - (at - spacing) };
}

// Colour is weighed by how solid it is, so empty pixels do not drag black into the paint.
function premultiplied(data: Uint8ClampedArray): Float32Array {
  const out = new Float32Array(data.length);
  for (let i = 0; i < data.length; i += 4) {
    const a = data[i + 3] / 255;
    out[i] = data[i] * a; out[i + 1] = data[i + 1] * a; out[i + 2] = data[i + 2] * a; out[i + 3] = data[i + 3];
  }
  return out;
}

/** Mixes every pixel under the brush, round or a picture tip, towards what `sample` returns for it. */
function mix(img: Pixels, x: number, y: number, r: number, strength: number, sample: (before: Float32Array, px: number, py: number, out: number[]) => void, tip?: Stamp) {
  const { width: w, height: h, data } = img;
  const before = premultiplied(data), want = [0, 0, 0, 0];
  // A tip is fitted so that its longer side spans the brush.
  const scale = tip ? (r * 2) / Math.max(tip.width, tip.height) : 1;
  const cover = (px: number, py: number) => {
    if (!tip) return Math.min(1, Math.max(0, (r - Math.hypot(px - x, py - y)) / Math.max(1, r * 0.5)));
    const u = Math.floor((px - x) / scale + tip.width / 2), v = Math.floor((py - y) / scale + tip.height / 2);
    return u < 0 || v < 0 || u >= tip.width || v >= tip.height ? 0 : tip.alpha[v * tip.width + u] / 255;
  };
  for (let py = Math.max(0, Math.floor(y - r)); py <= Math.min(h - 1, Math.ceil(y + r)); py++)
    for (let px = Math.max(0, Math.floor(x - r)); px <= Math.min(w - 1, Math.ceil(x + r)); px++) {
      const k = cover(px, py) * strength;
      if (!k) continue;
      const i = (py * w + px) * 4;
      sample(before, px, py, want);
      const a = before[i + 3] + (want[3] - before[i + 3]) * k;
      if (a < 0.5) { data[i + 3] = 0; continue; }
      for (let c = 0; c < 3; c++) data[i + c] = (before[i + c] + (want[c] - before[i + c]) * k) * (255 / a);
      data[i + 3] = a;
    }
}

export function smudgeRegion(img: Pixels, x: number, y: number, r: number, dx: number, dy: number, strength: number, tip?: Stamp) {
  const { width: w, height: h } = img;
  mix(img, x, y, r, strength * 0.9, (before, px, py, out) => {
    const a = Math.min(w - 1, Math.max(0, Math.round(px - dx))), b = Math.min(h - 1, Math.max(0, Math.round(py - dy)));
    for (let c = 0; c < 4; c++) out[c] = before[(b * w + a) * 4 + c];
  }, tip);
}

export function blendRegion(img: Pixels, x: number, y: number, r: number, strength: number, tip?: Stamp) {
  const { width: w, height: h } = img, step = Math.max(1, Math.round(r / 6));
  mix(img, x, y, r, strength, (before, px, py, out) => {
    out.fill(0);
    let n = 0;
    for (let dy = -2; dy <= 2; dy++)
      for (let dx = -2; dx <= 2; dx++) {
        const a = px + dx * step, b = py + dy * step;
        if (a < 0 || b < 0 || a >= w || b >= h) continue;
        n++;
        for (let c = 0; c < 4; c++) out[c] += before[(b * w + a) * 4 + c];
      }
    for (let c = 0; c < 4; c++) out[c] /= n;
  }, tip);
}

/** The most a layer may grow to on a side. */
export const MAX_GROWN = 4096;
const STEP = 256;
export interface Pads { l: number; t: number; r: number; b: number }

/** Extra pixels needed on each side to hold `box`, in whole steps; null if that would pass the limit. */
export function padsFor(size: { width: number; height: number }, box: { x: number; y: number; width: number; height: number }): Pads | null {
  const more = (v: number) => (v > 0 ? Math.ceil(v / STEP) * STEP : 0);
  const pads = { l: more(-box.x), t: more(-box.y), r: more(box.x + box.width - size.width), b: more(box.y + box.height - size.height) };
  return size.width + pads.l + pads.r > MAX_GROWN || size.height + pads.t + pads.b > MAX_GROWN ? null : pads;
}

/** The object with room added round its picture, so nothing already on it moves on the board. */
export function grow(o: Obj, size: { width: number; height: number }, pads: Pads): Obj {
  const ux = o.width / size.width, uy = o.height / size.height;
  const left = (o.flipX ? pads.r : pads.l) * ux, right = (o.flipX ? pads.l : pads.r) * ux;
  const top = (o.flipY ? pads.b : pads.t) * uy, bottom = (o.flipY ? pads.t : pads.b) * uy;
  const width = o.width + left + right, height = o.height + top + bottom;
  const middle = { x: o.x - left + width / 2, y: o.y - top + height / 2 };
  // A turned object turns about its middle, which has just moved.
  const c = o.rotation ? rotate(middle, center(o), o.rotation) : middle;
  return { ...o, x: c.x - width / 2, y: c.y - height / 2, width, height };
}
