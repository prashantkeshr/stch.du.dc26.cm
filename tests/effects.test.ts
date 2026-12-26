import { describe, expect, it } from 'vitest';
import { applyEffect, curveTable, EFFECTS } from '../src/model/effects';
import { cleanLook, develop, NEUTRAL } from '../src/model/develop';
import { tune } from '../src/model/retouch';
import { coverCrop, gridSlots } from '../src/model/collage';

/** A 6 by 6 picture with a different colour in every pixel. */
const picture = () => {
  const data = new Uint8ClampedArray(6 * 6 * 4);
  for (let i = 0; i < 36; i++) data.set([(i * 37) % 256, (i * 11) % 256, (i * 91) % 256, 255], i * 4);
  return data;
};
const colours = (d: Uint8ClampedArray) => new Set(Array.from({ length: d.length / 4 }, (_, i) => d.slice(i * 4, i * 4 + 3).join())).size;

describe('picture effects', () => {
  it('every effect changes the picture at full strength, leaves it alone at none, and keeps transparency', () => {
    for (const [key] of EFFECTS) {
      const none = picture(), full = picture();
      applyEffect(none, 6, 6, key, 0);
      applyEffect(full, 6, 6, key, 100);
      expect(none, key).toEqual(picture());
      expect(full, key).not.toEqual(picture());
      expect(full.filter((_, i) => i % 4 === 3).every((a) => a === 255), key).toBe(true);
    }
  });
  it('pixelate, posterise and threshold reduce the colours', () => {
    for (const key of ['pixelate', 'posterise', 'threshold'] as const) {
      const d = picture();
      applyEffect(d, 6, 6, key, 100);
      expect(colours(d), key).toBeLessThan(colours(picture()));
    }
  });
  it('curves pass through their points and stay straight without any', () => {
    expect(curveTable([])[77]).toBe(77);
    const t = curveTable([{ x: 128, y: 200 }]);
    expect([t[0], t[128], t[255]]).toEqual([0, 200, 255]);
    for (let i = 1; i < 256; i++) expect(t[i]).toBeGreaterThanOrEqual(t[i - 1]);
  });
  it('a channel curve and colour balance move only their own colour', () => {
    const grey = () => new Uint8ClampedArray([128, 128, 128, 255]);
    const a = grey();
    develop(a, 1, 1, { ...NEUTRAL, curves: { r: [{ x: 128, y: 200 }] } });
    expect([...a]).toEqual([200, 128, 128, 255]);
    const b = grey();
    develop(b, 1, 1, { ...NEUTRAL, balanceB: 50 });
    expect(b[2]).toBeGreaterThan(128);
    expect([b[0], b[1]]).toEqual([128, 128]);
  });
  it('selective colour changes only the chosen hue', () => {
    const d = new Uint8ClampedArray([200, 40, 40, 255, 40, 40, 200, 255]);
    develop(d, 2, 1, { ...NEUTRAL, pickHue: 0, pickSat: -100 });
    expect(d[0]).toBe(d[1]);
    expect([...d.slice(4, 7)]).toEqual([40, 40, 200]);
  });
});

describe('retouch brushes', () => {
  const spot = (rgb: number[]) => ({ data: new Uint8ClampedArray([...rgb, 255]), width: 1, height: 1 });
  it('dodge lightens, burn darkens, sponge drains colour', () => {
    const d = spot([100, 100, 100]), b = spot([100, 100, 100]), s = spot([200, 40, 40]);
    tune(d, 0, 0, 3, 'dodge', null);
    tune(b, 0, 0, 3, 'burn', null);
    tune(s, 0, 0, 3, 'sponge', null);
    expect(d.data[0]).toBeGreaterThan(100);
    expect(b.data[0]).toBeLessThan(100);
    expect(s.data[0] - s.data[1]).toBeLessThan(160);
  });
  it('red eye darkens strong red and leaves skin alone', () => {
    const eye = spot([220, 30, 40]), skin = spot([200, 150, 130]);
    tune(eye, 0, 0, 3, 'redeye', null);
    tune(skin, 0, 0, 3, 'redeye', null);
    expect(eye.data[0]).toBeLessThan(80);
    expect([...skin.data]).toEqual([200, 150, 130, 255]);
  });
});

describe('photo grids', () => {
  it('crops a picture to cover its box without stretching', () => {
    expect(coverCrop(200, 100, 100, 100)).toEqual({ x: 0.25, y: 0, w: 0.5, h: 1 });
    expect(coverCrop(100, 200, 100, 100)).toEqual({ x: 0, y: 0.25, w: 1, h: 0.5 });
  });
  it('lays out slots that fill the area with gaps', () => {
    const slots = gridSlots('2x2', 210, 210, 10);
    expect(slots).toEqual([{ x: 0, y: 0, width: 100, height: 100 }, { x: 110, y: 0, width: 100, height: 100 }, { x: 0, y: 110, width: 100, height: 100 }, { x: 110, y: 110, width: 100, height: 100 }]);
    expect(gridSlots('big-and-two', 310, 210, 10)).toHaveLength(3);
  });
});

describe('saved looks', () => {
  it('keeps only known settings with sensible values', () => {
    expect(cleanLook({ exposure: 1, effect: 'emboss', effectAmount: 40, nonsense: 1, temperature: 'x', curves: { r: [{ x: 1, y: 2 }, { x: 'a', y: 1 }], q: [] } }))
      .toEqual({ exposure: 1, effect: 'emboss', effectAmount: 40, curves: { r: [{ x: 1, y: 2 }] } });
    expect(cleanLook(null)).toEqual({});
  });
});
