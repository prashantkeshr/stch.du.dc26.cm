import { describe, expect, it } from 'vitest';
import { combineMask, dab, featherMask, floodFill, gradientFill, invertMask, warp } from '../src/model/retouch';
import { innerCrop, ratioCrop } from '../src/model/collage';
import { describeStep } from '../src/model/history';
import { createDoc, createObj } from '../src/model/factory';

/** 8 by 8: left half black, right half white. */
const half = () => {
  const data = new Uint8ClampedArray(8 * 8 * 4);
  for (let i = 0; i < 64; i++) data.set(i % 8 < 4 ? [0, 0, 0, 255] : [255, 255, 255, 255], i * 4);
  return { data, width: 8, height: 8 };
};
const at = (p: ReturnType<typeof half>, x: number, y: number) => [...p.data.slice((y * 8 + x) * 4, (y * 8 + x) * 4 + 4)];

describe('painting tools', () => {
  it('fills the connected colour only, inside any selection', () => {
    const p = half();
    floodFill(p, 1, 1, [255, 0, 0], 10, null);
    expect(at(p, 3, 7)).toEqual([255, 0, 0, 255]);
    expect(at(p, 4, 0)).toEqual([255, 255, 255, 255]);
  });
  it('blends a gradient from one end of the drag to the other', () => {
    const p = half();
    gradientFill(p, { x: 0, y: 0 }, { x: 7, y: 0 }, [255, 0, 0], [0, 0, 255], null);
    expect(at(p, 0, 3)[0]).toBeGreaterThan(220);
    expect(at(p, 7, 3)[2]).toBeGreaterThan(220);
  });
  it('adds, subtracts, inverts and feathers selections', () => {
    const a = Uint8Array.from([1, 1, 0, 0]), b = Uint8Array.from([0, 1, 1, 0]);
    expect([...combineMask(a, b, 'add')]).toEqual([1, 1, 1, 0]);
    expect([...combineMask(a, b, 'subtract')]).toEqual([1, 0, 0, 0]);
    expect([...invertMask(a)]).toEqual([0, 0, 1, 1]);
    const soft = featherMask(Uint8Array.from([1, 1, 1, 0, 0, 0]), 6, 1, 1);
    expect(soft[0]).toBe(1);
    expect(soft[2]).toBeGreaterThan(soft[3]);
    expect(soft[3]).toBeGreaterThan(0);
  });
  it('bloats, pinches and twirls inside the brush only', () => {
    for (const mode of ['bloat', 'pinch', 'twirl'] as const) {
      const p = half();
      warp(p, 5, 4, 4, mode);
      expect(p.data, mode).not.toEqual(half().data);
      expect(at(p, 0, 0), mode).toEqual([0, 0, 0, 255]);
    }
  });
});

describe('crop and straighten', () => {
  it('centres a crop of a chosen shape', () => {
    expect(ratioCrop(400, 200, 1)).toEqual({ x: 0.25, y: 0, w: 0.5, h: 1 });
  });
  it('finds the part of a turned picture with no empty corners', () => {
    expect(innerCrop(400, 200, 0)).toEqual({ width: 400, height: 200 });
    const c = innerCrop(400, 200, 10);
    expect(c.width).toBeLessThan(400);
    expect(c.width / c.height).toBeCloseTo(2);
  });
});

describe('undo history', () => {
  it('says what each step did', () => {
    const doc = createDoc(), o = createObj('rect', { x: 0, y: 0, width: 10, height: 10 });
    const withOne = { ...doc, pages: [{ ...doc.pages[0], objects: { [o.id]: o }, order: [o.id] }] };
    expect(describeStep(doc, withOne)).toBe(`Added ${o.name}`);
    expect(describeStep(withOne, doc)).toBe(`Removed ${o.name}`);
    const moved = { ...withOne, pages: [{ ...withOne.pages[0], objects: { [o.id]: { ...o, x: 5 } } }] };
    expect(describeStep(withOne, moved)).toBe(`Moved ${o.name}`);
    expect(describeStep(doc, { ...doc, name: 'New' })).toBe('Renamed the project');
  });
});

describe('brush hardness', () => {
  it('a hard brush is solid to its edge, a soft one fades', () => {
    const hard = half(), soft = half();
    dab(hard, 1, 1, 3, { mode: 'paint', color: [255, 0, 0] }, null, 0.02);
    dab(soft, 1, 1, 3, { mode: 'paint', color: [255, 0, 0] }, null, 1);
    expect(at(hard, 3, 1)[0]).toBe(255);
    expect(at(soft, 3, 1)[0]).toBeGreaterThan(0);
    expect(at(soft, 3, 1)[0]).toBeLessThan(150);
  });
});
