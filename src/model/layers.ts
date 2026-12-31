// Layers inside one picture: stacking, blending, masks and adjustments that leave the pixels alone.
import { NEUTRAL, develop } from './develop';
import { curveTable, type CurvePoint } from './effects';
import type { Pixels } from './retouch';
import type { LayerStyle, SavedLayer } from './types';

export const BLENDS = ['normal', 'multiply', 'screen', 'overlay', 'darken', 'lighten', 'color-dodge', 'color-burn', 'hard-light', 'soft-light', 'difference', 'exclusion', 'hue', 'saturation', 'color', 'luminosity'] as const;
export type Blend = (typeof BLENDS)[number];
export type Adjustment = NonNullable<SavedLayer['adjust']>;
export interface Layer {
  id: string; name: string; visible: boolean; opacity: number; blend: Blend;
  pixels?: Pixels;
  /** only the alpha is read: clear hides, solid shows */
  mask?: Pixels;
  /** present on adjustment layers, which have no pixels of their own */
  adjust?: Adjustment;
  style?: LayerStyle;
  /** filters applied on the way out, so they can be changed later */
  filters?: SavedLayer['filters'];
  /** name of the folder it sits in, and whether that folder is hidden */
  folder?: string;
  folderOff?: boolean;
  /** the folder's own strength and blending, the same on each of its layers */
  folderOpacity?: number;
  folderBlend?: Blend;
}

export const NO_ADJUSTMENT: Adjustment = { brightness: 0, contrast: 0, saturation: 0, invert: false };

export function newMask(width: number, height: number): Pixels {
  const data = new Uint8ClampedArray(width * height * 4).fill(255);
  return { data, width, height };
}

// Worked out once for each set of points, not once for each pixel.
const tables = new WeakMap<CurvePoint[], Uint8ClampedArray>();
const tableFor = (points: CurvePoint[]) => tables.get(points) ?? tables.set(points, curveTable(points)).get(points)!;

export function adjustPixel([r, g, b]: number[], a: Adjustment): [number, number, number] {
  const c = a.contrast >= 0 ? 1 + a.contrast / 50 : 1 + a.contrast / 100;
  const black = a.black ?? 0, span = Math.max(1, (a.white ?? 255) - black), gamma = a.gamma ?? 1;
  const out = [r, g, b].map((v) => {
    // Levels, then the three-point curve, then brightness and contrast.
    let x = Math.max(0, Math.min(1, (v - black) / span)) ** (1 / gamma);
    if (a.curve) x = tableFor(a.curve)[Math.round(x * 255)] / 255;
    x += ((a.shadows ?? 0) * bump(x, 0.25) + (a.midtones ?? 0) * bump(x, 0.5) + (a.highlights ?? 0) * bump(x, 0.75)) / 200;
    return (x * 255 - 127.5) * c + 127.5 + a.brightness * 1.275;
  });
  const grey = out[0] * 0.299 + out[1] * 0.587 + out[2] * 0.114, s = 1 + a.saturation / 100;
  let [x, y, z] = out.map((v) => grey + (v - grey) * s);
  if (a.hue) {
    const rad = (a.hue * Math.PI) / 180, cos = Math.cos(rad), sin = Math.sin(rad) / Math.sqrt(3), k = (1 - cos) / 3;
    [x, y, z] = [x * (cos + k) + y * (k - sin) + z * (k + sin), x * (k + sin) + y * (cos + k) + z * (k - sin), x * (k - sin) + y * (k + sin) + z * (cos + k)];
  }
  return [x, y, z].map((v) => { const n = Math.max(0, Math.min(255, v)); return Math.round(a.invert ? 255 - n : n); }) as [number, number, number];
}
/** A smooth hump around one tone that leaves black and white alone. */
const bump = (x: number, at: number) => Math.max(0, 1 - Math.abs(x - at) * 3) * Math.min(1, x * 8, (1 - x) * 8);

type Rgb = [number, number, number];
const each: Partial<Record<Blend, (under: number, over: number) => number>> = {
  normal: (_, o) => o,
  multiply: (u, o) => (u * o) / 255,
  screen: (u, o) => 255 - ((255 - u) * (255 - o)) / 255,
  overlay: (u, o) => (u < 128 ? (2 * u * o) / 255 : 255 - (2 * (255 - u) * (255 - o)) / 255),
  darken: Math.min,
  lighten: Math.max,
  'color-dodge': (u, o) => (u === 0 ? 0 : o === 255 ? 255 : Math.min(255, (u * 255) / (255 - o))),
  'color-burn': (u, o) => (u === 255 ? 255 : o === 0 ? 0 : 255 - Math.min(255, ((255 - u) * 255) / o)),
  'hard-light': (u, o) => (o < 128 ? (2 * u * o) / 255 : 255 - (2 * (255 - u) * (255 - o)) / 255),
  'soft-light': (u, o) => {
    const b = u / 255, t = o / 255, d = b <= 0.25 ? ((16 * b - 12) * b + 4) * b : Math.sqrt(b);
    return 255 * (t <= 0.5 ? b - (1 - 2 * t) * b * (1 - b) : b + (2 * t - 1) * (d - b));
  },
  difference: (u, o) => Math.abs(u - o),
  exclusion: (u, o) => u + o - (2 * u * o) / 255,
};

// The four colour modes work on the three channels together.
const lum = (c: Rgb) => 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2];
const sat = (c: Rgb) => Math.max(...c) - Math.min(...c);
function withLum(c: Rgb, l: number): Rgb {
  const d = l - lum(c);
  let out = c.map((v) => v + d) as Rgb;
  const lo = Math.min(...out), hi = Math.max(...out);
  if (lo < 0) out = out.map((v) => l + ((v - l) * l) / (l - lo)) as Rgb;
  if (hi > 255) out = out.map((v) => l + ((v - l) * (255 - l)) / (hi - l)) as Rgb;
  return out;
}
function withSat(c: Rgb, s: number): Rgb {
  const lo = Math.min(...c), hi = Math.max(...c);
  return c.map((v) => (hi === lo ? 0 : ((v - lo) * s) / (hi - lo))) as Rgb;
}
function blendColour(mode: Blend, u: Rgb, o: Rgb): Rgb {
  const one = each[mode];
  if (one) return [one(u[0], o[0]), one(u[1], o[1]), one(u[2], o[2])];
  if (mode === 'hue') return withLum(withSat(o, sat(u)), lum(u));
  if (mode === 'saturation') return withLum(withSat(u, sat(o)), lum(u));
  if (mode === 'color') return withLum(o, lum(u));
  return withLum(u, lum(o));
}

export interface Area { x: number; y: number; width: number; height: number }

/** Flattens the stack, bottom first, into `out`; `area` limits the work to what changed. `quick` leaves styles off while painting. */
export function composite(layers: Layer[], out: Pixels, area: Area = { x: 0, y: 0, width: out.width, height: out.height }, quick = false) {
  const d = out.data;
  // A style spreads past the pixels that changed, so then everything is redone.
  if (!quick && layers.some((l) => hasStyle(l) || l.filters)) area = { x: 0, y: 0, width: out.width, height: out.height };
  for (let y = area.y; y < area.y + area.height; y++) d.fill(0, (y * out.width + area.x) * 4, (y * out.width + area.x + area.width) * 4);
  const grouped = folded(layers, out, area, quick);
  const stack = quick ? grouped : grouped.flatMap((l) => { const f = filtered(l); return hasStyle(f) ? styled(f, out.width, out.height) : [f]; });
  for (const layer of stack) {
    if (!layer.visible || layer.folderOff || !layer.opacity) continue;
    for (let y = area.y; y < area.y + area.height; y++)
      for (let k = (y * out.width + area.x) * 4, end = k + area.width * 4; k < end; k += 4) {
        const strength = layer.opacity * (layer.mask ? layer.mask.data[k + 3] / 255 : 1);
        if (layer.adjust) {
          if (!d[k + 3] || !strength) continue;
          const made = adjustPixel([d[k], d[k + 1], d[k + 2]], layer.adjust);
          for (let c = 0; c < 3; c++) d[k + c] += (made[c] - d[k + c]) * strength;
          continue;
        }
        const src = layer.pixels!.data, a = (src[k + 3] / 255) * strength;
        if (!a) continue;
        const under = d[k + 3] / 255, total = a + under * (1 - a);
        const made = under && layer.blend !== 'normal' ? blendColour(layer.blend, [d[k], d[k + 1], d[k + 2]], [src[k], src[k + 1], src[k + 2]]) : null;
        for (let c = 0; c < 3; c++) {
          const colour = made ? src[k + c] + (made[c] - src[k + c]) * under : src[k + c];
          d[k + c] = (colour * a + d[k + c] * under * (1 - a)) / total;
        }
        d[k + 3] = total * 255;
      }
  }
  return out;
}

const ownWay = (l: Layer) => !!l.folder && ((l.folderOpacity ?? 1) < 1 || (l.folderBlend ?? 'normal') !== 'normal');

/** A folder with its own opacity or blend is flattened first, then laid down as one layer. */
function folded(layers: Layer[], out: Pixels, area: Area, quick: boolean): Layer[] {
  if (!layers.some(ownWay)) return layers;
  const made: Layer[] = [];
  for (let i = 0; i < layers.length; i++) {
    const first = layers[i];
    if (!ownWay(first)) { made.push(first); continue; }
    let end = i;
    while (layers[end + 1]?.folder === first.folder) end++;
    const inside = layers.slice(i, end + 1).map((l) => ({ ...l, folder: undefined, folderOpacity: undefined, folderBlend: undefined }));
    const pixels = { data: new Uint8ClampedArray(out.data.length), width: out.width, height: out.height };
    composite(inside, pixels, area, quick);
    made.push({ id: first.id, name: first.folder!, visible: true, folderOff: first.folderOff, opacity: first.folderOpacity ?? 1, blend: first.folderBlend ?? 'normal', pixels });
    i = end;
  }
  return made;
}

function filtered(l: Layer): Layer {
  if (!l.pixels || !l.filters) return l;
  const data = l.pixels.data.slice();
  develop(data, l.pixels.width, l.pixels.height, { ...NEUTRAL, ...l.filters });
  return { ...l, pixels: { ...l.pixels, data } };
}

const hasStyle = (l: Layer) => !!l.pixels && !!l.style && Object.values(l.style).some(Boolean);
const hex = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));

/** Two sweeps of a box average: a soft blur of one channel. */
function blurred(a: Float32Array, w: number, h: number, r: number): Float32Array {
  if (r < 1) return a;
  const pass = (from: Float32Array, length: number, lines: number, step: number, jump: number) => {
    const to = new Float32Array(from.length);
    for (let line = 0; line < lines; line++) {
      let sum = 0;
      const get = (i: number) => (i < 0 || i >= length ? 0 : from[line * jump + i * step]);
      for (let i = -r; i <= r; i++) sum += get(i);
      for (let i = 0; i < length; i++) {
        to[line * jump + i * step] = sum / (2 * r + 1);
        sum += get(i + r + 1) - get(i - r);
      }
    }
    return to;
  };
  return pass(pass(a, w, h, 1, w), h, w, w, 1);
}

/** How far each clear pixel is from solid ones, near enough for an outline. */
function distance(a: Float32Array, w: number, h: number): Float32Array {
  const d = Float32Array.from(a, (v) => (v > 0.5 ? 0 : 1e9));
  const sweep = (xs: number, ys: number) => {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const x = xs > 0 ? i : w - 1 - i, y = ys > 0 ? j : h - 1 - j, k = y * w + x;
      const px = x - xs, py = y - ys;
      if (px >= 0 && px < w) d[k] = Math.min(d[k], d[k - xs] + 1);
      if (py >= 0 && py < h) {
        d[k] = Math.min(d[k], d[py * w + x] + 1);
        if (px >= 0 && px < w) d[k] = Math.min(d[k], d[py * w + px] + 1.414);
      }
    }
  };
  sweep(1, 1); sweep(-1, -1); sweep(1, -1); sweep(-1, 1);
  return d;
}

/** A styled layer as plain layers: what falls behind it first, then itself. */
function styled(l: Layer, w: number, h: number): Layer[] {
  const src = l.pixels!.data, st = l.style!;
  const alpha = new Float32Array(w * h);
  for (let i = 0; i < alpha.length; i++) alpha[i] = (src[i * 4 + 3] / 255) * (l.mask ? l.mask.data[i * 4 + 3] / 255 : 1);
  const plate = (color: string, at: (x: number, y: number) => number): Layer => {
    const data = new Uint8ClampedArray(w * h * 4), [r, g, b] = hex(color);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const k = (y * w + x) * 4;
      data[k] = r; data[k + 1] = g; data[k + 2] = b; data[k + 3] = at(x, y) * 255;
    }
    return { ...l, pixels: { data, width: w, height: h }, mask: undefined, style: undefined, blend: 'normal' };
  };
  const at = (a: Float32Array, x: number, y: number) => (x < 0 || y < 0 || x >= w || y >= h ? 0 : a[y * w + x]);
  const made: Layer[] = [];
  if (st.shadow) {
    const soft = blurred(alpha, w, h, Math.round(st.shadow.blur)), dx = Math.round(st.shadow.x), dy = Math.round(st.shadow.y);
    made.push(plate(st.shadow.color, (x, y) => at(soft, x - dx, y - dy) * 0.7));
  }
  if (st.glow) {
    const soft = blurred(alpha, w, h, Math.round(st.glow.blur));
    made.push(plate(st.glow.color, (x, y) => Math.min(1, at(soft, x, y) * 3)));
  }
  if (st.stroke) {
    const far = distance(alpha, w, h), width = st.stroke.width;
    made.push(plate(st.stroke.color, (x, y) => Math.max(0, Math.min(1, width + 1 - far[y * w + x]))));
  }
  let face = l;
  if (st.bevel) {
    const soft = blurred(alpha, w, h, Math.max(1, Math.round(st.bevel.size)));
    const data = src.slice(), reach = Math.max(1, Math.round(st.bevel.size));
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      // Light from the top left: edges facing it brighten, the others darken.
      const lift = (at(soft, x + reach, y + reach) - at(soft, x - reach, y - reach)) * 160;
      const k = (y * w + x) * 4;
      for (let c = 0; c < 3; c++) data[k + c] = src[k + c] + lift;
    }
    face = { ...l, pixels: { data, width: w, height: h } };
  }
  return [...made, { ...face, style: undefined }];
}
