import { describe, expect, it } from 'vitest';
import { createObj } from '../src/model/factory';
import { blendRegion, cropFrame, grow, padsFor, paintSize, smudgeRegion, stamps, toPixel } from '../src/model/paint';

const img = (width: number, height: number, at: (x: number) => number[]) => {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i++) data.set(at(i % width), i * 4);
  return { data, width, height };
};

describe('paint layers', () => {
  it('sizes a new layer at two pixels a unit, and never past 2048 on a side', () => {
    expect(paintSize(600, 400)).toEqual({ width: 1200, height: 800 });
    expect(paintSize(3000, 1500)).toEqual({ width: 2048, height: 1024 });
  });
  it('finds the pixel under the pointer on a moved, turned, flipped or cropped layer', () => {
    const o = createObj('image', { x: 100, y: 100, width: 200, height: 100 });
    expect(toPixel(o, { width: 400, height: 200 }, { x: 150, y: 125 })).toEqual({ x: 100, y: 50 });
    expect(toPixel({ ...o, flipX: true }, { width: 400, height: 200 }, { x: 150, y: 125 })).toEqual({ x: 300, y: 50 });
    const turned = toPixel({ ...o, rotation: 180 }, { width: 400, height: 200 }, { x: 250, y: 175 });
    expect([Math.round(turned.x), Math.round(turned.y)]).toEqual([100, 50]);
    expect(toPixel({ ...o, crop: { x: 0.5, y: 0, w: 0.5, h: 1 } }, { width: 400, height: 200 }, { x: 100, y: 100 })).toEqual({ x: 200, y: 0 });
  });
  it('spaces touches evenly and carries the remainder to the next move', () => {
    const first = stamps({ x: 0, y: 0 }, { x: 25, y: 0 }, 10, 0);
    expect(first.points.map((p) => p.x)).toEqual([10, 20]);
    expect(stamps({ x: 25, y: 0 }, { x: 40, y: 0 }, 10, first.rest).points.map((p) => p.x)).toEqual([30, 40]);
  });
  it('smudges colour along without darkening it where it meets empty space', () => {
    const red = img(20, 3, (x) => (x < 10 ? [200, 0, 0, 255] : [0, 0, 0, 0]));
    smudgeRegion(red, 11, 1, 4, 3, 0, 1);
    const p = (x: number) => [...red.data.slice((20 + x) * 4, (20 + x) * 4 + 4)];
    expect(p(11)[3]).toBeGreaterThan(0);
    expect(p(11)[0]).toBeGreaterThanOrEqual(199);
    expect(p(18)).toEqual([0, 0, 0, 0]);
  });
  it('blends a hard edge between two colours', () => {
    const two = img(20, 3, (x) => (x < 10 ? [200, 0, 0, 255] : [0, 0, 200, 255]));
    blendRegion(two, 10, 1, 5, 1);
    const p = (x: number) => [...two.data.slice((20 + x) * 4, (20 + x) * 4 + 4)];
    expect(p(9)[2]).toBeGreaterThan(0);
    expect(p(10)[0]).toBeGreaterThan(0);
    expect(p(1)).toEqual([200, 0, 0, 255]);
  });
});

describe('layers that grow', () => {
  it('asks for room in whole steps, only on the sides that need it, and refuses past the limit', () => {
    const size = { width: 400, height: 200 };
    expect(padsFor(size, { x: 10, y: 10, width: 50, height: 50 })).toEqual({ l: 0, t: 0, r: 0, b: 0 });
    expect(padsFor(size, { x: -5, y: 150, width: 20, height: 80 })).toEqual({ l: 256, t: 0, r: 0, b: 256 });
    expect(padsFor(size, { x: 9000, y: 0, width: 10, height: 10 })).toBeNull();
  });
  it('keeps everything already painted where it was, even when turned or flipped', () => {
    const size = { width: 400, height: 200 }, pads = { l: 256, t: 0, r: 0, b: 256 };
    for (const o of [createObj('image', { x: 10, y: 20, width: 200, height: 100 }), createObj('image', { x: 10, y: 20, width: 200, height: 100, rotation: 30, flipX: true })]) {
      const bigger = grow(o, size, pads), next = { width: 656, height: 456 };
      for (const p of [{ x: 30, y: 40 }, { x: 150, y: 90 }]) {
        const before = toPixel(o, size, p), after = toPixel(bigger, next, p);
        expect(after.x).toBeCloseTo(before.x + 256, 6);
        expect(after.y).toBeCloseTo(before.y, 6);
      }
    }
  });
});

describe('smudge and blend with a picture tip', () => {
  // a tip that only paints along its middle row
  const line = { width: 9, height: 9, alpha: Uint8Array.from({ length: 81 }, (_, i) => (Math.floor(i / 9) === 4 ? 255 : 0)) };
  const two = () => img(20, 9, (x) => (x < 10 ? [200, 0, 0, 255] : [0, 0, 200, 255]));
  const at = (p: { data: Uint8ClampedArray }, x: number, y: number) => [...p.data.slice((y * 20 + x) * 4, (y * 20 + x) * 4 + 4)];
  it('blends only where the tip paints', () => {
    const p = two();
    blendRegion(p, 10, 4, 4, 1, line);
    expect(at(p, 10, 4)[0]).toBeGreaterThan(0);
    expect(at(p, 10, 2)).toEqual([0, 0, 200, 255]);
  });
  it('smudges only where the tip paints', () => {
    const p = two();
    smudgeRegion(p, 11, 4, 4, 3, 0, 1, line);
    expect(at(p, 11, 4)[0]).toBeGreaterThan(0);
    expect(at(p, 11, 2)).toEqual([0, 0, 200, 255]);
  });
});

describe('cropped layers', () => {
  it('gives the part of the picture that shows, in whole pixels', () => {
    const o = createObj('image', { width: 200, height: 100 });
    expect(cropFrame(o, { width: 400, height: 200 })).toEqual({ x: 0, y: 0, width: 400, height: 200 });
    expect(cropFrame({ ...o, crop: { x: 0.25, y: 0.5, w: 0.5, h: 0.333 } }, { width: 400, height: 200 })).toEqual({ x: 100, y: 100, width: 200, height: 67 });
  });
});
