// Two pieces of pixel art-making: bending a picture of text between two curves, and mesh gradients.
import type { Pixels } from './retouch';

/** Offsets of the left, middle and right of an edge, as shares of the picture's height. Up is negative. */
export type Edge = [number, number, number];
export const SHAPES: Record<string, { top: Edge; bottom: Edge }> = {
  Arch: { top: [0, -0.8, 0], bottom: [0, -0.8, 0] },
  Valley: { top: [0, 0.8, 0], bottom: [0, 0.8, 0] },
  Bulge: { top: [0, -0.6, 0], bottom: [0, 0.6, 0] },
  Pinch: { top: [-0.4, 0.2, -0.4], bottom: [0.4, -0.2, 0.4] },
  Rise: { top: [0.5, 0, -0.5], bottom: [0.5, 0, -0.5] },
  Flare: { top: [0, 0, -0.9], bottom: [0, 0, 0.9] },
};

/** A smooth curve through the three offsets. */
const along = ([a, b, c]: Edge, t: number) => a * (2 * t - 1) * (t - 1) + b * 4 * t * (1 - t) + c * t * (2 * t - 1);

export function envelope(src: Pixels, top: Edge, bottom: Edge): Pixels {
  const { width, height } = src;
  const edges = Array.from({ length: width }, (_, x) => {
    const t = width > 1 ? x / (width - 1) : 0;
    const up = along(top, t) * height;
    return [up, Math.max(up + 1, height + along(bottom, t) * height)];
  });
  const first = Math.floor(Math.min(...edges.map((e) => e[0]))), last = Math.ceil(Math.max(...edges.map((e) => e[1])));
  const out: Pixels = { data: new Uint8ClampedArray(width * (last - first) * 4), width, height: last - first };
  edges.forEach(([up, down], x) => {
    for (let y = 0; y < out.height; y++) {
      // Each column is stretched to fill the space between the two curves.
      const v = ((y + first + 0.5 - up) / (down - up)) * height - 0.5;
      if (v < -0.5 || v >= height - 0.5) continue;
      const a = Math.max(0, Math.floor(v)), b = Math.min(height - 1, a + 1), f = Math.max(0, v - a);
      for (let c = 0; c < 4; c++) out.data[(y * width + x) * 4 + c] = src.data[(a * width + x) * 4 + c] * (1 - f) + src.data[(b * width + x) * 4 + c] * f;
    }
  });
  return out;
}

/** Nine colours in a three by three grid, blended smoothly; the middle point can be moved. */
export function meshPixels(width: number, height: number, colors: string[], mid: { x: number; y: number }): Pixels {
  const rgb = colors.map((c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)));
  const data = new Uint8ClampedArray(width * height * 4);
  const mx = Math.max(0.05, Math.min(0.95, mid.x)), my = Math.max(0.05, Math.min(0.95, mid.y));
  // Where a position falls among the three rows or columns: 0 to 2, eased at the joins.
  const place = (t: number, m: number): [number, number] => {
    const i = t <= m ? 0 : 1;
    const f = i ? (t - m) / (1 - m) : t / m;
    return [i, f * f * (3 - 2 * f)];
  };
  for (let y = 0; y < height; y++) {
    const [row, fy] = place(height > 1 ? y / (height - 1) : 0, my);
    for (let x = 0; x < width; x++) {
      const [col, fx] = place(width > 1 ? x / (width - 1) : 0, mx);
      const k = (y * width + x) * 4, i = row * 3 + col;
      for (let c = 0; c < 3; c++) {
        const top = rgb[i][c] + (rgb[i + 1][c] - rgb[i][c]) * fx, low = rgb[i + 3][c] + (rgb[i + 4][c] - rgb[i + 3][c]) * fx;
        data[k + c] = top + (low - top) * fy;
      }
      data[k + 3] = 255;
    }
  }
  return { data, width, height };
}
