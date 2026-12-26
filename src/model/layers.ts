// Layers inside one picture: stacking, blending, masks and adjustments that leave the pixels alone.
import type { Pixels } from './retouch';

export const BLENDS = ['normal', 'multiply', 'screen', 'overlay', 'darken', 'lighten'] as const;
export type Blend = (typeof BLENDS)[number];
export interface Adjustment { brightness: number; contrast: number; saturation: number; invert: boolean }
export interface Layer {
  id: string; name: string; visible: boolean; opacity: number; blend: Blend;
  pixels?: Pixels;
  /** only the alpha is read: clear hides, solid shows */
  mask?: Pixels;
  /** present on adjustment layers, which have no pixels of their own */
  adjust?: Adjustment;
}

export const NO_ADJUSTMENT: Adjustment = { brightness: 0, contrast: 0, saturation: 0, invert: false };

export function newMask(width: number, height: number): Pixels {
  const data = new Uint8ClampedArray(width * height * 4).fill(255);
  return { data, width, height };
}

export function adjustPixel([r, g, b]: number[], a: Adjustment): [number, number, number] {
  const c = a.contrast >= 0 ? 1 + a.contrast / 50 : 1 + a.contrast / 100;
  const out = [r, g, b].map((v) => (v - 127.5) * c + 127.5 + a.brightness * 1.275);
  const grey = out[0] * 0.299 + out[1] * 0.587 + out[2] * 0.114, s = 1 + a.saturation / 100;
  return out.map((v) => { const x = Math.max(0, Math.min(255, grey + (v - grey) * s)); return Math.round(a.invert ? 255 - x : x); }) as [number, number, number];
}

const mix: Record<Blend, (under: number, over: number) => number> = {
  normal: (_, o) => o,
  multiply: (u, o) => (u * o) / 255,
  screen: (u, o) => 255 - ((255 - u) * (255 - o)) / 255,
  overlay: (u, o) => (u < 128 ? (2 * u * o) / 255 : 255 - (2 * (255 - u) * (255 - o)) / 255),
  darken: Math.min,
  lighten: Math.max,
};

export interface Area { x: number; y: number; width: number; height: number }

/** Flattens the stack, bottom first, into `out`; `area` limits the work to what changed. */
export function composite(layers: Layer[], out: Pixels, area: Area = { x: 0, y: 0, width: out.width, height: out.height }) {
  const d = out.data;
  for (let y = area.y; y < area.y + area.height; y++) d.fill(0, (y * out.width + area.x) * 4, (y * out.width + area.x + area.width) * 4);
  for (const layer of layers) {
    if (!layer.visible || !layer.opacity) continue;
    const blend = mix[layer.blend];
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
        for (let c = 0; c < 3; c++) {
          const colour = under ? src[k + c] + (blend(d[k + c], src[k + c]) - src[k + c]) * under : src[k + c];
          d[k + c] = (colour * a + d[k + c] * under * (1 - a)) / total;
        }
        d[k + 3] = total * 255;
      }
  }
  return out;
}
