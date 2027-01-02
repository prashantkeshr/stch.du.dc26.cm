// Light, colour and detail changes worked out pixel by pixel. The result is stored as a new picture.
import { applyLut, cleanLut, type Lut } from './cube';
import { clarity, vibrance } from './presence';
import { applyEffect, curveTable, type CurvePoint } from './effects';

export type Channel = 'rgb' | 'r' | 'g' | 'b';
export interface Develop { exposure: number; shadows: number; midtones: number; highlights: number; temperature: number; tint: number; sharpen: number; soften: number; grain: number; black: number; white: number; gamma: number; vignette: number; duotone: number;
  /** colour balance in the middle tones */
  balanceR: number; balanceG: number; balanceB: number;
  /** selective colour: the hue picked, and what happens to it */
  pickHue: number; pickShift: number; pickSat: number; pickLight: number;
  curves: Partial<Record<Channel, CurvePoint[]>>; effect: string; effectAmount: number;
  vibrance: number; clarity: number;
  /** colour table from a .cube file, and how strongly it applies */
  lut?: Lut; lutAmount: number;
  /** colours for shadows, middles and highlights, and how strongly they replace the picture's own */
  gradient?: string[]; mapAmount: number }
export type NumberKey = Exclude<keyof Develop, 'curves' | 'effect' | 'lut' | 'gradient'>;

export const NEUTRAL: Develop = { exposure: 0, shadows: 0, midtones: 0, highlights: 0, temperature: 0, tint: 0, sharpen: 0, soften: 0, grain: 0, black: 0, white: 255, gamma: 1, vignette: 0, duotone: 0,
  balanceR: 0, balanceG: 0, balanceB: 0, pickHue: 0, pickShift: 0, pickSat: 0, pickLight: 0, curves: {}, effect: '', effectAmount: 100, vibrance: 0, clarity: 0, lutAmount: 100, mapAmount: 0 };

export const CONTROLS: [NumberKey, string, number, number, number][] = [
  // key, name, min, max, step
  ['exposure', 'Exposure', -2, 2, 0.1], ['shadows', 'Curve: shadows', -100, 100, 1], ['midtones', 'Curve: midtones', -100, 100, 1],
  ['highlights', 'Curve: highlights', -100, 100, 1], ['temperature', 'Temperature', -100, 100, 1], ['tint', 'Tint', -100, 100, 1],
  ['sharpen', 'Sharpen', 0, 100, 1], ['soften', 'Noise reduction', 0, 100, 1], ['grain', 'Grain', 0, 100, 1],
  ['black', 'Levels: black point', 0, 200, 1], ['white', 'Levels: white point', 55, 255, 1], ['gamma', 'Levels: midpoint', 0.3, 3, 0.05],
  ['vignette', 'Vignette', 0, 100, 1], ['duotone', 'Duotone', 0, 100, 1],
  ['vibrance', 'Vibrance', -100, 100, 1], ['clarity', 'Clarity', -100, 100, 1],
];

export const BALANCE: [NumberKey, string, number, number, number][] = [
  ['balanceR', 'Cyan to red', -100, 100, 1], ['balanceG', 'Magenta to green', -100, 100, 1], ['balanceB', 'Yellow to blue', -100, 100, 1],
  ['pickHue', 'Selective: which hue', 0, 360, 1], ['pickShift', 'Selective: shift hue', -180, 180, 1], ['pickSat', 'Selective: saturation', -100, 100, 1], ['pickLight', 'Selective: lightness', -100, 100, 1],
];

function toHsl(r: number, g: number, b: number): [number, number, number] {
  const max = Math.max(r, g, b) / 255, min = Math.min(r, g, b) / 255, l = (max + min) / 2, c = max - min;
  if (!c) return [0, 0, l];
  const [x, y, z] = [r / 255, g / 255, b / 255];
  const h = max === x ? ((y - z) / c + 6) % 6 : max === y ? (z - x) / c + 2 : (x - y) / c + 4;
  return [h * 60, c / (1 - Math.abs(2 * l - 1)), l];
}
function fromHsl(h: number, s: number, l: number): number[] {
  const a = s * Math.min(l, 1 - l);
  return [0, 8, 4].map((n) => { const k = (n + h / 30) % 12; return 255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))); });
}

/** Curves per channel, then balance in the middle tones, then the one picked hue. */
function grade(data: Uint8ClampedArray, d: Develop) {
  const all = d.curves.rgb?.length ? curveTable(d.curves.rgb) : null;
  const each = (['r', 'g', 'b'] as const).map((c) => (d.curves[c]?.length ? curveTable(d.curves[c]!) : null));
  const balance = [d.balanceR, d.balanceG, d.balanceB];
  if (all || each.some(Boolean) || balance.some(Boolean))
    for (let i = 0; i < data.length; i += 4)
      for (let c = 0; c < 3; c++) {
        let v = data[i + c];
        if (all) v = all[v];
        if (each[c]) v = each[c]![v];
        data[i + c] = v + balance[c] * 0.4 * Math.max(0, 1 - Math.abs(v - 128) / 128);
      }
  if (!d.pickShift && !d.pickSat && !d.pickLight) return;
  for (let i = 0; i < data.length; i += 4) {
    const [h, s, l] = toHsl(data[i], data[i + 1], data[i + 2]);
    const away = Math.abs(((h - d.pickHue + 540) % 360) - 180);
    const k = s < 0.08 ? 0 : Math.max(0, Math.min(1, (45 - away) / 15));
    if (!k) continue;
    const out = fromHsl((h + d.pickShift * k + 360) % 360, Math.max(0, Math.min(1, s * (1 + (d.pickSat / 100) * k))), Math.max(0, Math.min(1, l + (d.pickLight / 200) * k)));
    for (let c = 0; c < 3; c++) data[i + c] = out[c];
  }
}

/** A tone curve that keeps black and white fixed and bends around the quarter, half and three-quarter points. */
function curve(d: Develop): Uint8ClampedArray {
  const bump = (x: number, at: number) => Math.max(0, 1 - Math.abs(x - at) / 0.25);
  const gain = 2 ** d.exposure;
  return Uint8ClampedArray.from({ length: 256 }, (_, i) => {
    const level = Math.min(1, Math.max(0, (i - d.black) / Math.max(1, d.white - d.black))) ** (1 / d.gamma);
    const x = Math.min(1, level * gain);
    const bend = d.shadows * bump(x, 0.25) + d.midtones * bump(x, 0.5) + d.highlights * bump(x, 0.75);
    return Math.round((x + (bend / 100) * 0.18) * 255);
  });
}

/** Average of each pixel and its eight neighbours. */
function blurred(data: Uint8ClampedArray, w: number, h: number): Uint8ClampedArray {
  const out = new Uint8ClampedArray(data);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      for (let c = 0; c < 3; c++) {
        let sum = 0, n = 0;
        for (let dy = -1; dy <= 1; dy++)
          for (let dx = -1; dx <= 1; dx++) {
            const px = x + dx, py = y + dy;
            if (px >= 0 && py >= 0 && px < w && py < h) { sum += data[(py * w + px) * 4 + c]; n++; }
          }
        out[(y * w + x) * 4 + c] = sum / n;
      }
  return out;
}

export function develop(data: Uint8ClampedArray, w: number, h: number, d: Develop): void {
  const tone = curve(d);
  const shift = [d.temperature * 0.4, -d.tint * 0.3, -d.temperature * 0.4];
  for (let i = 0; i < data.length; i += 4)
    for (let c = 0; c < 3; c++) data[i + c] = tone[data[i + c]] + shift[c];
  grade(data, d);
  if (d.vibrance) vibrance(data, d.vibrance);
  if (d.lut) applyLut(data, d.lut, d.lutAmount);
  if (d.clarity) clarity(data, w, h, d.clarity);
  applyEffect(data, w, h, d.effect, d.effectAmount);
  if (d.soften || d.sharpen) {
    const soft = blurred(data, w, h);
    const k = d.sharpen / 100 - d.soften / 100;
    for (let i = 0; i < data.length; i += 4)
      for (let c = 0; c < 3; c++) data[i + c] = data[i + c] + (data[i + c] - soft[i + c]) * k * (k > 0 ? 1.5 : 1);
  }
  if (d.grain) {
    // Seeded, so the preview and the saved picture have the same grain.
    let seed = 7;
    for (let i = 0; i < data.length; i += 4) {
      seed = (seed * 48271) % 2147483647;
      const n = ((seed / 2147483647) - 0.5) * d.grain * 0.8;
      for (let c = 0; c < 3; c++) data[i + c] = data[i + c] + n;
    }
  }
  if (d.duotone) {
    // Shadows take a deep ink and highlights a warm paper.
    const dark = [29, 24, 74], light = [255, 225, 200], k = d.duotone / 100;
    for (let i = 0; i < data.length; i += 4) {
      const v = (data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114) / 255;
      for (let c = 0; c < 3; c++) data[i + c] = data[i + c] * (1 - k) + (dark[c] + (light[c] - dark[c]) * v) * k;
    }
  }
  if (d.mapAmount && d.gradient) {
    const stops = d.gradient.map((c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16))), k = d.mapAmount / 100;
    for (let i = 0; i < data.length; i += 4) {
      const v = ((data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114) / 255) * 2;
      const a = stops[v < 1 ? 0 : 1], b = stops[v < 1 ? 1 : 2], t = v < 1 ? v : v - 1;
      for (let c = 0; c < 3; c++) data[i + c] = data[i + c] * (1 - k) + (a[c] + (b[c] - a[c]) * t) * k;
    }
  }
  if (d.vignette) {
    const cx = (w - 1) / 2, cy = (h - 1) / 2, far = Math.hypot(cx, cy) || 1;
    for (let i = 0; i < data.length; i += 4) {
      const x = (i / 4) % w, y = Math.floor(i / 4 / w);
      const fall = Math.max(0, Math.hypot(x - cx, y - cy) / far - 0.35) / 0.65;
      for (let c = 0; c < 3; c++) data[i + c] = data[i + c] * (1 - fall * fall * (d.vignette / 100));
    }
  }
}

/** How many pixels there are at each brightness. */
export function histogram(data: Uint8ClampedArray): number[] {
  const out = new Array<number>(256).fill(0);
  for (let i = 0; i < data.length; i += 4) out[Math.round(data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114)]++;
  return out;
}

/** A saved filter read back from storage: known settings only. */
export function cleanLook(raw: unknown): Partial<Develop> {
  const r = (raw ?? {}) as Record<string, any>;
  const out: Record<string, unknown> = {};
  for (const [key, neutral] of Object.entries(NEUTRAL))
    if (typeof neutral === 'number' && Number.isFinite(r[key])) out[key] = r[key];
  if (typeof r.effect === 'string' && r.effect) out.effect = r.effect;
  if (r.curves && typeof r.curves === 'object') {
    const curves = Object.entries(r.curves)
      .filter(([c, p]) => ['rgb', 'r', 'g', 'b'].includes(c) && Array.isArray(p))
      .map(([c, p]) => [c, (p as any[]).filter((q) => Number.isFinite(q?.x) && Number.isFinite(q?.y)).map((q) => ({ x: q.x, y: q.y }))]);
    if (curves.length) out.curves = Object.fromEntries(curves);
  }
  if (Array.isArray(r.gradient) && r.gradient.length === 3 && r.gradient.every((c: unknown) => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c))) out.gradient = r.gradient;
  const lut = cleanLut(r.lut);
  if (lut) out.lut = lut;
  return out as Partial<Develop>;
}
