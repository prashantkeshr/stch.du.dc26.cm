import { describe, expect, it } from 'vitest';
import { develop, NEUTRAL } from '../src/model/develop';

/** A w by h picture of one grey, with an optional darker right half. */
const picture = (w: number, h: number, left: number, right = left) =>
  Uint8ClampedArray.from({ length: w * h * 4 }, (_, i) => (i % 4 === 3 ? 255 : ((i >> 2) % w) < w / 2 ? left : right));
const run = (data: Uint8ClampedArray, change: Partial<typeof NEUTRAL>, w = 4, h = 4) => { develop(data, w, h, { ...NEUTRAL, ...change }); return data; };

describe('developing a photo', () => {
  it('leaves every pixel alone when nothing is changed', () => {
    expect(run(picture(4, 4, 90, 200), {})).toEqual(picture(4, 4, 90, 200));
  });
  it('exposure brightens, temperature shifts red against blue, tint moves green', () => {
    expect(run(picture(4, 4, 100), { exposure: 1 })[0]).toBe(200);
    const warm = run(picture(4, 4, 100), { temperature: 50 });
    expect(warm[0]).toBeGreaterThan(warm[2]);
    expect(run(picture(4, 4, 100), { tint: -50 })[1]).toBeGreaterThan(100);
  });
  it('the curve lifts shadows without moving black or white', () => {
    const out = run(picture(4, 4, 64), { shadows: 100 });
    expect(out[0]).toBeGreaterThan(64);
    expect(run(picture(4, 4, 0, 255), { shadows: 100, highlights: -100 })[0]).toBe(0);
  });
  it('sharpening strengthens an edge and grain adds variation', () => {
    const sharp = run(picture(4, 4, 80, 160), { sharpen: 100 });
    expect(sharp[4]).toBeLessThan(80);
    expect(sharp[8]).toBeGreaterThan(160);
    expect(new Set(run(picture(4, 4, 128), { grain: 60 }).filter((_, i) => i % 4 === 0)).size).toBeGreaterThan(3);
  });
});
