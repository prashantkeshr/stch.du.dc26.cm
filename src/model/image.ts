// Non-destructive picture editing: adjustments, filter presets, crop, and plain-background removal.
import type { Adjust, Crop, Obj } from './types';

export const ADJUSTMENTS: [keyof Adjust, string, number, number, number][] = [
  // key, name, neutral, min, max
  ['brightness', 'Brightness', 100, 0, 200], ['contrast', 'Contrast', 100, 0, 200], ['saturation', 'Saturation', 100, 0, 200],
  ['hue', 'Hue', 0, -180, 180], ['grayscale', 'Black and white', 0, 0, 100], ['sepia', 'Sepia', 0, 0, 100], ['invert', 'Invert', 0, 0, 100],
];

const CSS: Record<keyof Adjust, string> = {
  brightness: 'brightness', contrast: 'contrast', saturation: 'saturate', hue: 'hue-rotate', grayscale: 'grayscale', sepia: 'sepia', invert: 'invert',
};

export function filterCss(a: Adjust | undefined): string {
  return ADJUSTMENTS.filter(([k, , neutral]) => a?.[k] !== undefined && a[k] !== neutral)
    .map(([k]) => `${CSS[k]}(${a![k]}${k === 'hue' ? 'deg' : '%'})`).join(' ');
}

export const FILTERS: [string, Adjust | undefined][] = [
  ['Original', undefined],
  ['Black and white', { grayscale: 100, contrast: 110 }],
  ['Sepia', { sepia: 80, contrast: 95 }],
  ['Vivid', { saturation: 140, contrast: 110 }],
  ['Muted', { saturation: 60, brightness: 105, contrast: 90 }],
  ['Warm', { sepia: 30, saturation: 120 }],
  ['Cool', { hue: 15, saturation: 90, brightness: 102 }],
];

const FULL: Crop = { x: 0, y: 0, w: 1, h: 1 };

/** Sets the visible part of a picture; the box follows so the pixels neither move nor stretch. */
export function setCrop(o: Obj, crop: Crop): Obj {
  const now = o.crop ?? FULL;
  const x = Math.min(0.99, Math.max(0, crop.x)), y = Math.min(0.99, Math.max(0, crop.y));
  const next = { x, y, w: Math.min(1 - x, Math.max(0.01, crop.w)), h: Math.min(1 - y, Math.max(0.01, crop.h)) };
  const fullW = o.width / now.w, fullH = o.height / now.h;
  return {
    ...o,
    x: o.x + (next.x - now.x) * fullW, y: o.y + (next.y - now.y) * fullH,
    width: next.w * fullW, height: next.h * fullH,
    crop: next.x === 0 && next.y === 0 && next.w === 1 && next.h === 1 ? undefined : next,
  };
}

/** Flood-fills inwards from the edges, making pixels close to the corner colour transparent. Returns how many. */
export function removeBackground(px: Uint8ClampedArray, width: number, height: number, tolerance: number): number {
  const [r, g, b] = px;
  const limit = (tolerance / 100) * 441;
  const seen = new Uint8Array(width * height);
  const queue: number[] = [];
  const visit = (i: number) => {
    if (seen[i]) return;
    seen[i] = 1;
    const k = i * 4;
    if (px[k + 3] === 0 || Math.hypot(px[k] - r, px[k + 1] - g, px[k + 2] - b) <= limit) queue.push(i);
  };
  for (let x = 0; x < width; x++) { visit(x); visit((height - 1) * width + x); }
  for (let y = 0; y < height; y++) { visit(y * width); visit(y * width + width - 1); }
  for (let n = 0; n < queue.length; n++) {
    const i = queue[n], x = i % width;
    if (x > 0) visit(i - 1);
    if (x < width - 1) visit(i + 1);
    if (i >= width) visit(i - width);
    if (i < width * (height - 1)) visit(i + width);
  }
  for (const i of queue) px[i * 4 + 3] = 0;
  return queue.length;
}
