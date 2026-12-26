// Pixel work on a picture: paint, erase, clone, heal, and selections that limit all of them.
import type { Point } from './types';

export interface Pixels { data: Uint8ClampedArray; width: number; height: number }
export type Mask = Uint8Array | null;
export type Brush =
  | { mode: 'paint'; color: [number, number, number] }
  | { mode: 'erase' }
  | { mode: 'clone' | 'heal'; from: Pixels; dx: number; dy: number };

/** How much the source area differs from the surroundings of the spot, measured on a ring around the brush. */
function toneShift(img: Pixels, from: Pixels, x: number, y: number, r: number, dx: number, dy: number): [number, number, number] {
  const sum = [0, 0, 0];
  let n = 0;
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * Math.PI * 2;
    const px = Math.round(x + Math.cos(a) * (r + 1)), py = Math.round(y + Math.sin(a) * (r + 1));
    const sx = px + dx, sy = py + dy;
    if (px < 0 || py < 0 || px >= img.width || py >= img.height || sx < 0 || sy < 0 || sx >= from.width || sy >= from.height) continue;
    const d = (py * img.width + px) * 4, s = (sy * from.width + sx) * 4;
    for (let c = 0; c < 3; c++) sum[c] += img.data[d + c] - from.data[s + c];
    n++;
  }
  return n ? [sum[0] / n, sum[1] / n, sum[2] / n] : [0, 0, 0];
}

/** One soft round touch of the brush. Returns the rectangle that changed. */
export function dab(img: Pixels, x: number, y: number, r: number, brush: Brush, mask: Mask) {
  const x0 = Math.max(0, Math.floor(x - r)), y0 = Math.max(0, Math.floor(y - r));
  const x1 = Math.min(img.width - 1, Math.ceil(x + r)), y1 = Math.min(img.height - 1, Math.ceil(y + r));
  const dx = 'from' in brush ? Math.round(brush.dx) : 0, dy = 'from' in brush ? Math.round(brush.dy) : 0;
  const shift = brush.mode === 'heal' ? toneShift(img, brush.from, x, y, r, dx, dy) : [0, 0, 0];
  for (let py = y0; py <= y1; py++)
    for (let px = x0; px <= x1; px++) {
      const i = py * img.width + px;
      if (mask && !mask[i]) continue;
      // Solid in the middle, fading over the outer third.
      const a = Math.min(1, Math.max(0, (r - Math.hypot(px - x, py - y)) / Math.max(1, r * 0.35)));
      if (!a) continue;
      const k = i * 4, d = img.data;
      if (brush.mode === 'erase') d[k + 3] *= 1 - a;
      else if (brush.mode === 'paint') {
        for (let c = 0; c < 3; c++) d[k + c] = d[k + 3] ? d[k + c] + (brush.color[c] - d[k + c]) * a : brush.color[c];
        d[k + 3] = d[k + 3] + (255 - d[k + 3]) * a;
      } else {
        const sx = px + dx, sy = py + dy;
        if (sx < 0 || sy < 0 || sx >= brush.from.width || sy >= brush.from.height) continue;
        const s = (sy * brush.from.width + sx) * 4;
        for (let c = 0; c < 4; c++) d[k + c] = d[k + c] + (brush.from.data[s + c] + (c < 3 ? shift[c] : 0) - d[k + c]) * a;
      }
    }
  return { x: x0, y: y0, width: Math.max(0, x1 - x0 + 1), height: Math.max(0, y1 - y0 + 1) };
}

/** Everything inside a closed outline (even-odd). */
export function polygonMask(points: Point[], width: number, height: number): Uint8Array {
  const mask = new Uint8Array(width * height);
  for (let y = 0; y < height; y++) {
    const cy = y + 0.5;
    const xs: number[] = [];
    points.forEach((a, i) => {
      const b = points[(i + 1) % points.length];
      if ((a.y <= cy) !== (b.y <= cy)) xs.push(a.x + ((cy - a.y) / (b.y - a.y)) * (b.x - a.x));
    });
    xs.sort((m, n) => m - n);
    for (let i = 0; i + 1 < xs.length; i += 2)
      mask.fill(1, y * width + Math.max(0, Math.round(xs[i])), y * width + Math.max(0, Math.min(width, Math.round(xs[i + 1]))));
  }
  return mask;
}

/** The connected area whose colour is close to the clicked pixel. */
export function wandMask(img: Pixels, x: number, y: number, tolerance: number): Uint8Array {
  const { width, height, data } = img;
  const mask = new Uint8Array(width * height);
  const start = Math.round(y) * width + Math.round(x);
  if (start < 0 || start >= mask.length) return mask;
  const origin = data.slice(start * 4, start * 4 + 4);
  const limit = (tolerance / 100) * 441;
  const seen = new Uint8Array(mask.length);
  const queue = [start];
  seen[start] = 1;
  for (let n = 0; n < queue.length; n++) {
    const i = queue[n], k = i * 4, col = i % width;
    if (Math.hypot(data[k] - origin[0], data[k + 1] - origin[1], data[k + 2] - origin[2], data[k + 3] - origin[3]) > limit) continue;
    mask[i] = 1;
    for (const j of [col > 0 ? i - 1 : -1, col < width - 1 ? i + 1 : -1, i - width, i + width])
      if (j >= 0 && j < mask.length && !seen[j]) { seen[j] = 1; queue.push(j); }
  }
  return mask;
}

export const maskCount = (mask: Uint8Array) => mask.reduce((n, v) => n + v, 0);

/** Fills selected pixels from their surroundings, working inwards from the edge. */
export function removeSelected(img: Pixels, mask: Uint8Array): void {
  const { width: w, height: h, data } = img;
  const left = mask.slice();
  let edge: number[] = [];
  const beside = (i: number) => {
    const x = i % w, y = (i / w) | 0, out: number[] = [];
    for (let dy = -2; dy <= 2; dy++)
      for (let dx = -2; dx <= 2; dx++)
        if ((dx || dy) && x + dx >= 0 && x + dx < w && y + dy >= 0 && y + dy < h) out.push(i + dy * w + dx);
    return out;
  };
  left.forEach((v, i) => { if (v) edge.push(i); });
  while (edge.length) {
    const done: [number, number[]][] = [];
    for (const i of edge) {
      const known = beside(i).filter((j) => !left[j]);
      if (known.length < 5) continue;
      done.push([i, [0, 1, 2, 3].map((c) => known.reduce((n, j) => n + data[j * 4 + c], 0) / known.length)]);
    }
    // A selection covering nearly everything has no surroundings to copy.
    if (!done.length) break;
    for (const [i, colour] of done) { data.set(colour, i * 4); left[i] = 0; }
    edge = edge.filter((i) => left[i]);
  }
}

/** Pushes the pixels under a soft brush along by (dx, dy). Returns the rectangle that changed. */
export function push(img: Pixels, x: number, y: number, r: number, dx: number, dy: number) {
  const { width: w, height: h, data } = img;
  const x0 = Math.max(0, Math.floor(x - r)), y0 = Math.max(0, Math.floor(y - r));
  const x1 = Math.min(w - 1, Math.ceil(x + r)), y1 = Math.min(h - 1, Math.ceil(y + r));
  const before = data.slice();
  for (let py = y0; py <= y1; py++)
    for (let px = x0; px <= x1; px++) {
      const k = 1 - Math.hypot(px - x, py - y) / r;
      if (k <= 0) continue;
      const sx = Math.min(w - 1, Math.max(0, Math.round(px - dx * k * 1.5))), sy = Math.min(h - 1, Math.max(0, Math.round(py - dy * k * 1.5)));
      for (let c = 0; c < 4; c++) data[(py * w + px) * 4 + c] = before[(sy * w + sx) * 4 + c];
    }
  return { x: x0, y: y0, width: x1 - x0 + 1, height: y1 - y0 + 1 };
}
