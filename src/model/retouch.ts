// Pixel work on a picture: paint, erase, clone, heal, and selections that limit all of them.
import type { Stamp } from './brushes';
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
export function dab(img: Pixels, x: number, y: number, r: number, brush: Brush, mask: Mask, soft = 0.35, tip: Tip | Stamp = 'round') {
  const x0 = Math.max(0, Math.floor(x - r)), y0 = Math.max(0, Math.floor(y - r));
  const x1 = Math.min(img.width - 1, Math.ceil(x + r)), y1 = Math.min(img.height - 1, Math.ceil(y + r));
  const dx = 'from' in brush ? Math.round(brush.dx) : 0, dy = 'from' in brush ? Math.round(brush.dy) : 0;
  const shift = brush.mode === 'heal' ? toneShift(img, brush.from, x, y, r, dx, dy) : [0, 0, 0];
  for (let py = y0; py <= y1; py++)
    for (let px = x0; px <= x1; px++) {
      const i = py * img.width + px;
      if (mask && !mask[i]) continue;
      // Solid in the middle, fading over the outer part (a third unless told otherwise).
      const far = tip === 'square' ? Math.max(Math.abs(px - x), Math.abs(py - y)) : Math.hypot(px - x, py - y);
      let a = Math.min(1, Math.max(0, (r - far) / Math.max(1, r * soft)));
      if (typeof tip === 'object') {
        // The picture, fitted to the brush size.
        const k = Math.max(tip.width, tip.height) / (2 * r);
        const u = Math.floor((px + 0.5 - x) * k + tip.width / 2), v = Math.floor((py + 0.5 - y) * k + tip.height / 2);
        a = u < 0 || v < 0 || u >= tip.width || v >= tip.height ? 0 : tip.alpha[v * tip.width + u] / 255;
      }
      // Spray leaves separate dots; grain leaves paper showing through.
      if (tip === 'spray') a = noise(px, py, Math.round(x + y)) > 0.82 ? a : 0;
      else if (tip === 'grain') a *= 0.35 + 0.65 * noise(px, py, 0);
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

/** Wet paint: the colour on the brush takes up what it passes over, and recovers a little of its own. */
export function wetColor(img: Pixels, x: number, y: number, r: number, carried: [number, number, number], own: [number, number, number], wet: number): [number, number, number] {
  const sum = [0, 0, 0];
  let n = 0;
  const step = Math.max(1, r / 4);
  for (let dy = -r / 2; dy <= r / 2; dy += step)
    for (let dx = -r / 2; dx <= r / 2; dx += step) {
      const px = Math.round(x + dx), py = Math.round(y + dy);
      if (px < 0 || py < 0 || px >= img.width || py >= img.height) continue;
      const k = (py * img.width + px) * 4, a = img.data[k + 3] / 255;
      for (let c = 0; c < 3; c++) sum[c] += img.data[k + c] * a;
      n += a;
    }
  return carried.map((c, i) => {
    const taken = n ? c + (sum[i] / n - c) * wet * 0.3 : c;
    return Math.round(taken + (own[i] - taken) * (1 - wet) * 0.2);
  }) as [number, number, number];
}

/** Quick selection: grows from under the brush over colour close to it, a few brush widths at most. */
export function quickSelect(img: Pixels, x: number, y: number, r: number, mask: Mask, tolerance = 40): Uint8Array {
  const { width, height, data } = img, out = mask ? mask.slice() : new Uint8Array(width * height);
  // The colour right under the centre leads, so a brush over an edge does not average two colours.
  const cx = Math.max(0, Math.min(width - 1, Math.round(x))), cy = Math.max(0, Math.min(height - 1, Math.round(y)));
  const mid = cy * width + cx, want = [data[mid * 4], data[mid * 4 + 1], data[mid * 4 + 2]];
  const like = (i: number) => Math.max(Math.abs(data[i * 4] - want[0]), Math.abs(data[i * 4 + 1] - want[1]), Math.abs(data[i * 4 + 2] - want[2])) <= tolerance;
  const seen = new Uint8Array(width * height), reach = r * 3, todo = [mid];
  seen[mid] = 1;
  while (todo.length) {
    const i = todo.pop()!, px = i % width, py = (i / width) | 0;
    out[i] = 1;
    for (const [nx, ny] of [[px + 1, py], [px - 1, py], [px, py + 1], [px, py - 1]]) {
      const j = ny * width + nx;
      if (nx < 0 || ny < 0 || nx >= width || ny >= height || seen[j] || Math.hypot(nx - x, ny - y) > reach || !like(j)) continue;
      seen[j] = 1;
      todo.push(j);
    }
  }
  return out;
}

export type Touch = 'dodge' | 'burn' | 'sponge' | 'redeye';
/** A soft brush that lightens, darkens, drains colour or takes the red out of an eye. */
export function tune(img: Pixels, x: number, y: number, r: number, mode: Touch, mask: Mask) {
  const x0 = Math.max(0, Math.floor(x - r)), y0 = Math.max(0, Math.floor(y - r));
  const x1 = Math.min(img.width - 1, Math.ceil(x + r)), y1 = Math.min(img.height - 1, Math.ceil(y + r));
  for (let py = y0; py <= y1; py++)
    for (let px = x0; px <= x1; px++) {
      const i = py * img.width + px;
      if (mask && !mask[i]) continue;
      const a = Math.min(1, Math.max(0, (r - Math.hypot(px - x, py - y)) / Math.max(1, r * 0.35)));
      if (!a) continue;
      const k = i * 4, d = img.data;
      if (mode === 'redeye') {
        if (d[k] > 60 && d[k] > 1.8 * Math.max(d[k + 1], d[k + 2])) d[k] += ((d[k + 1] + d[k + 2]) / 2 - d[k]) * a;
        continue;
      }
      const grey = d[k] * 0.299 + d[k + 1] * 0.587 + d[k + 2] * 0.114;
      for (let c = 0; c < 3; c++) d[k + c] += mode === 'dodge' ? (255 - d[k + c]) * 0.12 * a : mode === 'burn' ? -d[k + c] * 0.12 * a : (grey - d[k + c]) * 0.3 * a;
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

/** The pixels under a soft brush, each with how strongly the brush covers it. */
function under(img: Pixels, x: number, y: number, r: number, each: (px: number, py: number, k: number) => void) {
  const x0 = Math.max(0, Math.floor(x - r)), y0 = Math.max(0, Math.floor(y - r));
  const x1 = Math.min(img.width - 1, Math.ceil(x + r)), y1 = Math.min(img.height - 1, Math.ceil(y + r));
  for (let py = y0; py <= y1; py++)
    for (let px = x0; px <= x1; px++) {
      const k = Math.min(1, Math.max(0, (r - Math.hypot(px - x, py - y)) / Math.max(1, r * 0.5)));
      if (k) each(px, py, k);
    }
  return { x: x0, y: y0, width: x1 - x0 + 1, height: y1 - y0 + 1 };
}

export function soften(img: Pixels, x: number, y: number, r: number) {
  const { width: w, height: h, data } = img;
  const before = data.slice(), step = Math.max(1, Math.round(r / 8));
  return under(img, x, y, r, (px, py, k) => {
    for (let c = 0; c < 4; c++) {
      let sum = 0, n = 0;
      for (let dy = -step; dy <= step; dy += step)
        for (let dx = -step; dx <= step; dx += step) {
          const a = px + dx, b = py + dy;
          if (a >= 0 && b >= 0 && a < w && b < h) { sum += before[(b * w + a) * 4 + c]; n++; }
        }
      const i = (py * w + px) * 4 + c;
      data[i] = before[i] + (sum / n - before[i]) * k;
    }
  });
}

/** Drags colour along with the finger: each pixel mixes with the one behind it. */
export function smudge(img: Pixels, x: number, y: number, r: number, dx: number, dy: number) {
  const { width: w, height: h, data } = img;
  const before = data.slice();
  return under(img, x, y, r, (px, py, k) => {
    const a = Math.min(w - 1, Math.max(0, Math.round(px - dx))), b = Math.min(h - 1, Math.max(0, Math.round(py - dy)));
    for (let c = 0; c < 4; c++) {
      const i = (py * w + px) * 4 + c;
      data[i] = before[i] + (before[(b * w + a) * 4 + c] - before[i]) * k * 0.75;
    }
  });
}

type Rgb = [number, number, number];

/** Paints the connected area of a similar colour. */
export function floodFill(img: Pixels, x: number, y: number, color: Rgb, tolerance: number, mask: Mask) {
  const area = wandMask(img, x, y, tolerance);
  area.forEach((v, i) => { if (v && (!mask || mask[i])) img.data.set([...color, 255], i * 4); });
}

/** A straight blend between two colours along the line that was dragged. */
export function gradientFill(img: Pixels, from: Point, to: Point, a: Rgb, b: Rgb, mask: Mask) {
  const dx = to.x - from.x, dy = to.y - from.y, long = dx * dx + dy * dy || 1;
  for (let i = 0; i < img.width * img.height; i++) {
    if (mask && !mask[i]) continue;
    const t = Math.max(0, Math.min(1, ((i % img.width - from.x) * dx + (Math.floor(i / img.width) - from.y) * dy) / long));
    img.data.set([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, 255], i * 4);
  }
}

export const invertMask = (m: Uint8Array) => m.map((v) => (v ? 0 : 1));
export const combineMask = (old: Uint8Array, next: Uint8Array, how: 'add' | 'subtract') =>
  old.map((v, i) => (how === 'add' ? v || next[i] : v && !next[i] ? 1 : 0));

/** How strongly each pixel belongs to the selection, with its edge softened over `r` pixels. */
export function featherMask(mask: Uint8Array, width: number, height: number, r: number): Float32Array {
  let from = Float32Array.from(mask);
  if (r < 1) return from;
  for (const [step, along, lines, length] of [[1, width, height, width], [width, 1, width, height]]) {
    const out = new Float32Array(from.length);
    for (let line = 0; line < lines; line++) {
      const at = (n: number) => from[line * along + Math.max(0, Math.min(length - 1, n)) * step];
      let sum = 0;
      for (let n = -r; n <= r; n++) sum += at(n);
      for (let n = 0; n < length; n++) {
        out[line * along + n * step] = sum / (2 * r + 1);
        sum += at(n + r + 1) - at(n - r);
      }
    }
    from = out;
  }
  return from;
}

/** Liquify inside a round brush: swell, squeeze or swirl. */
export function warp(img: Pixels, x: number, y: number, r: number, mode: 'bloat' | 'pinch' | 'twirl') {
  const { width, height, data } = img;
  const src = data.slice();
  const x0 = Math.max(0, Math.floor(x - r)), y0 = Math.max(0, Math.floor(y - r));
  const x1 = Math.min(width - 1, Math.ceil(x + r)), y1 = Math.min(height - 1, Math.ceil(y + r));
  for (let py = y0; py <= y1; py++)
    for (let px = x0; px <= x1; px++) {
      const dx = px - x, dy = py - y, far = Math.hypot(dx, dy) / r;
      if (far >= 1) continue;
      const k = (1 - far) ** 2;
      // Where this pixel's colour comes from.
      const turn = mode === 'twirl' ? k * 1.2 : 0, grow = mode === 'bloat' ? 1 - k * 0.45 : mode === 'pinch' ? 1 + k * 0.6 : 1;
      const sx = Math.max(0, Math.min(width - 1, x + (dx * Math.cos(turn) - dy * Math.sin(turn)) * grow));
      const sy = Math.max(0, Math.min(height - 1, y + (dx * Math.sin(turn) + dy * Math.cos(turn)) * grow));
      const ix = Math.floor(sx), iy = Math.floor(sy), fx = sx - ix, fy = sy - iy;
      const right = Math.min(width - 1, ix + 1), below = Math.min(height - 1, iy + 1);
      for (let c = 0; c < 4; c++) {
        const at = (qx: number, qy: number) => src[(qy * width + qx) * 4 + c];
        data[(py * width + px) * 4 + c] = (at(ix, iy) * (1 - fx) + at(right, iy) * fx) * (1 - fy) + (at(ix, below) * (1 - fx) + at(right, below) * fx) * fy;
      }
    }
  return { x: x0, y: y0, width: Math.max(0, x1 - x0 + 1), height: Math.max(0, y1 - y0 + 1) };
}

export type Tip = 'round' | 'square' | 'spray' | 'grain';
/** The same scattered value for the same place, so strokes look alike every time. */
function noise(x: number, y: number, seed: number) {
  let n = (x * 374761393 + y * 668265263 + seed * 2246822519) | 0;
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

/** Fills the masked pixels from the outside in, copying from whichever nearby patch looks most alike. */
export function inpaint(img: Pixels, mask: Uint8Array) {
  const { width, height, data } = img;
  const left = mask.slice();
  const known = (x: number, y: number) => x >= 0 && y >= 0 && x < width && y < height && !left[y * width + x];
  const P = 3, REACH = 24;
  let todo: number[] = [];
  left.forEach((v, i) => { if (v) todo.push(i); });
  for (let pass = 0; todo.length && pass < width + height; pass++) {
    const edge = todo.filter((i) => {
      const x = i % width, y = (i / width) | 0;
      return known(x - 1, y) || known(x + 1, y) || known(x, y - 1) || known(x, y + 1);
    });
    if (!edge.length) break;
    for (const i of edge) {
      const x = i % width, y = (i / width) | 0;
      let best = Infinity, from = -1;
      const tries = 220;
      for (let n = 0; n < tries; n++) {
        const sx = x + Math.round((noise(i, n, 1) - 0.5) * 2 * REACH), sy = y + Math.round((noise(i, n, 2) - 0.5) * 2 * REACH);
        // Only copy pixels that were there to begin with.
        if (sx < 0 || sy < 0 || sx >= width || sy >= height || mask[sy * width + sx]) continue;
        let score = 0, seen = 0;
        for (let dy = -P; dy <= P && score / Math.max(1, seen) < best * 4; dy++)
          for (let dx = -P; dx <= P; dx++) {
            if (!known(x + dx, y + dy) || !known(sx + dx, sy + dy)) continue;
            const a = ((y + dy) * width + x + dx) * 4, b = ((sy + dy) * width + sx + dx) * 4;
            score += (data[a] - data[b]) ** 2 + (data[a + 1] - data[b + 1]) ** 2 + (data[a + 2] - data[b + 2]) ** 2;
            seen++;
          }
        if (seen > 4 && score / seen < best) { best = score / seen; from = sy * width + sx; }
      }
      if (from >= 0) data.copyWithin(i * 4, from * 4, from * 4 + 4);
      else for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) if (known(x + dx, y + dy)) { data.copyWithin(i * 4, ((y + dy) * width + x + dx) * 4, ((y + dy) * width + x + dx) * 4 + 4); break; }
      left[i] = 0;
    }
    todo = todo.filter((i) => left[i]);
  }
}

/** The strongest edge near a point, so a lasso can follow outlines. Stays put on flat colour. */
export function snapToEdge(img: Pixels, p: Point, reach: number): Point {
  const { width, height, data } = img;
  const light = (x: number, y: number) => { const k = (y * width + x) * 4; return data[k] * 0.299 + data[k + 1] * 0.587 + data[k + 2] * 0.114; };
  let best = 40, found = p;
  for (let y = Math.max(1, Math.round(p.y - reach)); y <= Math.min(height - 2, p.y + reach); y++)
    for (let x = Math.max(1, Math.round(p.x - reach)); x <= Math.min(width - 2, p.x + reach); x++) {
      // Nearer edges are preferred over slightly stronger far ones.
      const score = Math.hypot(light(x + 1, y) - light(x - 1, y), light(x, y + 1) - light(x, y - 1)) * (1 - Math.hypot(x - p.x, y - p.y) / (reach * 2 + 1));
      if (score > best) { best = score; found = { x, y }; }
    }
  return found;
}

export function tilePattern(tile: Pixels, width: number, height: number): Pixels {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const s = ((y % tile.height) * tile.width + (x % tile.width)) * 4;
      data.set(tile.data.subarray(s, s + 4), (y * width + x) * 4);
    }
  return { data, width, height };
}

export interface Move { dx: number; dy: number; scale: number; turn: number }
/** Lifts the selected pixels, moves, sizes and turns them about their middle, and lays them back down. */
export function transformSelection(img: Pixels, mask: Uint8Array, how: Move): { pixels: Pixels; mask: Uint8Array } {
  const { width: w, height: h } = img;
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  mask.forEach((v, i) => { if (v) { const x = i % w, y = Math.floor(i / w); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } });
  const data = img.data.slice(), moved = new Uint8Array(w * h);
  if (x1 < 0) return { pixels: { data, width: w, height: h }, mask: moved };
  mask.forEach((v, i) => { if (v) data.fill(0, i * 4, i * 4 + 4); });
  const cx = (x0 + x1 + 1) / 2, cy = (y0 + y1 + 1) / 2, rad = (how.turn * Math.PI) / 180;
  const cos = Math.cos(rad), sin = Math.sin(rad), k = 1 / Math.max(0.01, how.scale);
  // Each destination pixel looks back to where it came from, so growing leaves no gaps.
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const px = x + 0.5 - cx - how.dx, py = y + 0.5 - cy - how.dy;
    const sx = Math.floor(cx + (px * cos + py * sin) * k), sy = Math.floor(cy + (py * cos - px * sin) * k);
    if (sx < 0 || sy < 0 || sx >= w || sy >= h || !mask[sy * w + sx]) continue;
    const from = (sy * w + sx) * 4, to = (y * w + x) * 4, a = img.data[from + 3] / 255, under = data[to + 3] / 255, total = a + under * (1 - a);
    moved[y * w + x] = 1;
    if (!total) continue;
    for (let c = 0; c < 3; c++) data[to + c] = (img.data[from + c] * a + data[to + c] * under * (1 - a)) / total;
    data[to + 3] = total * 255;
  }
  return { pixels: { data, width: w, height: h }, mask: moved };
}

/** Locked transparency: paint only shows where there was already something, as solid as it was. */
export function keepAlpha(after: Pixels, before: Uint8ClampedArray, area = { x: 0, y: 0, width: after.width, height: after.height }): void {
  for (let y = area.y; y < area.y + area.height; y++)
    for (let i = (y * after.width + area.x) * 4, end = i + area.width * 4; i < end; i += 4) {
      if (!before[i + 3]) for (let c = 0; c < 3; c++) after.data[i + c] = before[i + c];
      after.data[i + 3] = before[i + 3];
    }
}
