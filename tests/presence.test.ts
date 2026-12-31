import { describe, expect, it } from 'vitest';
import { applyLut, cleanLut, parseCube } from '../src/model/cube';
import { NEUTRAL, cleanLook, develop } from '../src/model/develop';
import { composite, type Layer } from '../src/model/layers';
import { keepAlpha } from '../src/model/retouch';

const px = (...v: number[]) => new Uint8ClampedArray(v);
const spread = (d: Uint8ClampedArray, i = 0) => Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2]);
/** a 2-point LUT that swaps red and blue */
const swap = ['TITLE "swap"', 'LUT_3D_SIZE 2', ...[0, 1].flatMap((b) => [0, 1].flatMap((g) => [0, 1].map((r) => `${b} ${g} ${r}`)))].join('\n');

describe('vibrance and clarity', () => {
  it('lifts dull colours much more than strong ones', () => {
    const data = px(140, 120, 120, 255, 250, 20, 20, 255);
    develop(data, 2, 1, { ...NEUTRAL, vibrance: 100 });
    expect(spread(data) / 20).toBeGreaterThan(1.5);
    expect(spread(data, 4) / 230).toBeLessThan(1.15);
  });
  it('clarity deepens an edge and leaves a flat area alone', () => {
    const w = 20, data = new Uint8ClampedArray(w * 4 * 4).map((_, i) => (i % 4 === 3 ? 255 : ((i >> 2) % w < 10 ? 100 : 160)));
    develop(data, w, 4, { ...NEUTRAL, clarity: 100 });
    expect(data[9 * 4]).toBeLessThan(100);
    expect(data[10 * 4]).toBeGreaterThan(160);
    const flat = px(90, 90, 90, 255);
    develop(flat, 1, 1, { ...NEUTRAL, clarity: 100 });
    expect([...flat]).toEqual([90, 90, 90, 255]);
  });
});

describe('.cube colour files', () => {
  it('reads a table and applies it at the chosen strength', () => {
    const lut = parseCube(swap, 'swap');
    const data = px(200, 50, 10, 255);
    applyLut(data, lut, 100);
    expect([...data]).toEqual([10, 50, 200, 255]);
    const half = px(200, 50, 10, 255);
    applyLut(half, lut, 50);
    expect(half[0]).toBeCloseTo(105, -1);
  });
  it('rejects what is not a table, and is kept with a saved filter', () => {
    expect(() => parseCube('hello', 'x')).toThrow(/cube/i);
    expect(() => parseCube('LUT_3D_SIZE 2\n0 0 0', 'x')).toThrow(/cube/i);
    expect(() => parseCube('LUT_3D_SIZE 999', 'x')).toThrow(/cube/i);
    const lut = parseCube(swap, 'swap');
    expect(cleanLook({ lut }).lut).toEqual(lut);
    expect(cleanLut({ name: 'bad', size: 33, table: 'AAAA' })).toBeUndefined();
  });
});

describe('locked transparency', () => {
  it('keeps clear pixels clear and soft edges as soft as they were', () => {
    const before = px(0, 0, 0, 0, 10, 10, 10, 128), after = px(255, 0, 0, 255, 255, 0, 0, 255);
    keepAlpha({ data: after, width: 2, height: 1 }, before);
    expect([...after]).toEqual([0, 0, 0, 0, 255, 0, 0, 128]);
  });
});

describe('folder opacity and blend', () => {
  const layer = (rgba: number[], extra: Partial<Layer> = {}): Layer => ({ id: String(Math.random()), name: 'l', visible: true, opacity: 1, blend: 'normal', pixels: { data: px(...rgba), width: 1, height: 1 }, ...extra });
  const flat = (list: Layer[]) => [...composite(list, { data: new Uint8ClampedArray(4), width: 1, height: 1 }).data];
  it('fades the folder as one piece, not layer by layer', () => {
    const inside = { folder: 'f', folderOpacity: 0.5 };
    expect(flat([layer([0, 0, 0, 255]), layer([255, 0, 0, 255], inside), layer([0, 255, 0, 255], inside)])).toEqual([0, 128, 0, 255]);
  });
  it('blends the whole folder with what is under it', () => {
    expect(flat([layer([100, 100, 100, 255]), layer([0, 255, 0, 255], { folder: 'f', folderBlend: 'multiply' })])).toEqual([0, 100, 0, 255]);
  });
});
