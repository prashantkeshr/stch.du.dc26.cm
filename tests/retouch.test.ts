import { describe, expect, it } from 'vitest';
import { dab, maskCount, polygonMask, wandMask, type Pixels } from '../src/model/retouch';

const make = (w: number, h: number, at: (x: number, y: number) => number[]): Pixels => {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) data.set(at(x, y), (y * w + x) * 4);
  return { data, width: w, height: h };
};
const px = (p: Pixels, x: number, y: number) => [...p.data.slice((y * p.width + x) * 4, (y * p.width + x) * 4 + 4)];
const white = [255, 255, 255, 255], red = [200, 0, 0, 255];

describe('retouching', () => {
  it('paints and erases only inside the brush and the selection', () => {
    const img = make(20, 20, () => white);
    const mask = polygonMask([{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 20 }, { x: 0, y: 20 }], 20, 20);
    dab(img, 10, 10, 4, { mode: 'paint', color: [200, 0, 0] }, mask);
    expect([px(img, 8, 10), px(img, 12, 10), px(img, 2, 2)]).toEqual([red, white, white]);
    dab(img, 8, 10, 3, { mode: 'erase' }, null);
    expect(px(img, 8, 10)[3]).toBe(0);
  });
  it('clones pixels from a source point as they were before the stroke', () => {
    const img = make(30, 10, (x) => (x < 10 ? red : white));
    dab(img, 20, 5, 3, { mode: 'clone', from: { ...img, data: img.data.slice() }, dx: -15, dy: 0 }, null);
    expect(px(img, 20, 5)).toEqual(red);
  });
  it('heals by taking texture from the source but the colour around the spot', () => {
    // A grey wall with one black mark; the clean source area is lighter than the wall around the mark.
    const img = make(40, 20, (x, y) => (x >= 28 && x <= 31 && y >= 8 && y <= 11 ? [0, 0, 0, 255] : x < 15 ? [220, 220, 220, 255] : [100, 100, 100, 255]));
    dab(img, 30, 10, 5, { mode: 'heal', from: { ...img, data: img.data.slice() }, dx: -23, dy: 0 }, null);
    expect(Math.abs(px(img, 30, 10)[0] - 100)).toBeLessThan(8);
  });
  it('selects a connected patch of similar colour', () => {
    const img = make(10, 10, (x) => (x === 5 ? [0, 0, 0, 255] : white));
    expect(maskCount(wandMask(img, 1, 1, 10))).toBe(50);
  });
});
