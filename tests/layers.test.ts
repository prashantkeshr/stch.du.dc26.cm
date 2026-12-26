import { describe, expect, it } from 'vitest';
import { adjustPixel, composite, newMask, type Layer } from '../src/model/layers';
import { dab, inpaint, snapToEdge, tilePattern, type Pixels } from '../src/model/retouch';

const solid = (r: number, g: number, b: number, a = 255, w = 4, h = 4): Pixels => {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) data.set([r, g, b, a], i * 4);
  return { data, width: w, height: h };
};
const layer = (p: Partial<Layer>): Layer => ({ id: 'l', name: 'L', visible: true, opacity: 1, blend: 'normal', ...p });
const first = (p: Pixels) => [...p.data.slice(0, 4)];
const flat = (layers: Layer[]) => { const out = solid(0, 0, 0, 0); composite(layers, out); return out; };

describe('picture layers', () => {
  it('stacks by opacity and blend, skipping hidden ones', () => {
    const base = layer({ pixels: solid(200, 100, 0) });
    expect(first(flat([base, layer({ pixels: solid(0, 0, 200), opacity: 0.5 })]))).toEqual([100, 50, 100, 255]);
    expect(first(flat([base, layer({ pixels: solid(128, 128, 128), blend: 'multiply' })]))).toEqual([100, 50, 0, 255]);
    expect(first(flat([base, layer({ pixels: solid(0, 0, 200), visible: false })]))).toEqual([200, 100, 0, 255]);
  });
  it('lets a mask hide a layer', () => {
    const mask = newMask(4, 4);
    mask.data[3] = 0;
    const out = flat([layer({ pixels: solid(10, 20, 30) }), layer({ pixels: solid(200, 200, 200), mask })]);
    expect(first(out)).toEqual([10, 20, 30, 255]);
    expect([...out.data.slice(4, 7)]).toEqual([200, 200, 200]);
  });
  it('adjusts what is underneath without changing it', () => {
    const base = solid(100, 100, 100);
    const out = flat([layer({ pixels: base }), layer({ adjust: { brightness: 0, contrast: 0, saturation: 0, invert: true } })]);
    expect(first(out)).toEqual([155, 155, 155, 255]);
    expect(first(base)).toEqual([100, 100, 100, 255]);
    expect(adjustPixel([200, 100, 50], { brightness: 0, contrast: 0, saturation: -100, invert: false })[0]).toBe(adjustPixel([200, 100, 50], { brightness: 0, contrast: 0, saturation: -100, invert: false })[2]);
  });
});

describe('brushes and repair', () => {
  it('a square tip reaches the corners a round one leaves', () => {
    const round = solid(0, 0, 0, 255, 9, 9), square = solid(0, 0, 0, 255, 9, 9);
    dab(round, 4, 4, 4, { mode: 'paint', color: [255, 0, 0] }, null, 0.02, 'round');
    dab(square, 4, 4, 4, { mode: 'paint', color: [255, 0, 0] }, null, 0.02, 'square');
    expect(round.data[(1 * 9 + 1) * 4]).toBe(0);
    expect(square.data[(1 * 9 + 1) * 4]).toBe(255);
  });
  it('fills a hole with the surrounding texture', () => {
    const p = solid(0, 0, 0, 255, 20, 20);
    for (let i = 0; i < 400; i++) p.data.set(Math.floor((i % 20) / 2) % 2 ? [255, 255, 255, 255] : [0, 0, 0, 255], i * 4);
    const want = p.data.slice(), mask = new Uint8Array(400);
    for (let y = 8; y < 12; y++) for (let x = 8; x < 12; x++) { mask[y * 20 + x] = 1; p.data.set([255, 0, 0, 255], (y * 20 + x) * 4); }
    inpaint(p, mask);
    let wrong = 0;
    mask.forEach((v, i) => { if (v && Math.abs(p.data[i * 4] - want[i * 4]) > 60) wrong++; });
    expect(wrong).toBeLessThanOrEqual(3);
  });
  it('pulls a lasso point onto the nearest edge', () => {
    const p = solid(0, 0, 0, 255, 20, 20);
    for (let y = 0; y < 20; y++) for (let x = 10; x < 20; x++) p.data.set([255, 255, 255, 255], (y * 20 + x) * 4);
    expect(snapToEdge(p, { x: 7, y: 5 }, 6).x).toBeGreaterThanOrEqual(9);
    expect(snapToEdge(p, { x: 7, y: 5 }, 6).x).toBeLessThanOrEqual(10);
    expect(snapToEdge(p, { x: 2, y: 5 }, 3)).toEqual({ x: 2, y: 5 });
  });
  it('repeats a tile across a picture', () => {
    const tile = solid(9, 9, 9, 255, 2, 2);
    tile.data.set([1, 2, 3, 255], 0);
    const big = tilePattern(tile, 5, 5);
    expect([...big.data.slice((2 * 5 + 4) * 4, (2 * 5 + 4) * 4 + 3)]).toEqual([1, 2, 3]);
  });
});
