import { describe, expect, it } from 'vitest';
import { SHAPES, envelope, meshPixels } from '../src/model/artwarp';
import type { Pixels } from '../src/model/retouch';

const solid = (w: number, h: number): Pixels => ({ data: new Uint8ClampedArray(w * h * 4).fill(255), width: w, height: h });
const alphaAt = (p: Pixels, x: number, y: number) => p.data[(y * p.width + x) * 4 + 3];

describe('text warp', () => {
  it('bends top and bottom edges by the offsets given', () => {
    const out = envelope(solid(21, 10), [0, -1, 0], [0, -1, 0]);
    expect(out.height).toBe(20);
    expect([alphaAt(out, 10, 0), alphaAt(out, 0, 0), alphaAt(out, 0, 12)]).toEqual([255, 0, 255]);
  });
  it('leaves a picture as it is with no bend, and offers named shapes', () => {
    expect(envelope(solid(4, 4), [0, 0, 0], [0, 0, 0]).height).toBe(4);
    expect(Object.keys(SHAPES)).toContain('Arch');
  });
});

describe('mesh gradient', () => {
  const colors = ['#ff0000', '#000000', '#0000ff', '#000000', '#00ff00', '#000000', '#000000', '#000000', '#ffffff'];
  const at = (p: Pixels, x: number, y: number) => [...p.data.slice((y * p.width + x) * 4, (y * p.width + x) * 4 + 3)];
  it('puts each colour at its place in the grid, the middle one where dragged', () => {
    const p = meshPixels(101, 101, colors, { x: 0.5, y: 0.5 });
    expect([at(p, 0, 0), at(p, 100, 0), at(p, 50, 50), at(p, 100, 100)]).toEqual([[255, 0, 0], [0, 0, 255], [0, 255, 0], [255, 255, 255]]);
    expect(at(meshPixels(101, 101, colors, { x: 0.25, y: 0.5 }), 25, 50)).toEqual([0, 255, 0]);
  });
});
