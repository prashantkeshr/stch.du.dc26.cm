import { describe, expect, it } from 'vitest';
import { develop, histogram, NEUTRAL } from '../src/model/develop';
import { createObj, createPage } from '../src/model/factory';
import { cutStroke, knife } from '../src/model/knife';
import { smudge, soften } from '../src/model/retouch';
import { traceOutlines } from '../src/model/trace';
import * as cmd from '../src/store/commands';

const picture = (w: number, h: number, at: (x: number, y: number) => number) => ({
  width: w, height: h,
  data: Uint8ClampedArray.from({ length: w * h * 4 }, (_, i) => (i % 4 === 3 ? 255 : at((i >> 2) % w, Math.floor((i >> 2) / w)))),
});

describe('photo brushes and filters', () => {
  it('softening averages a hard edge, smudging carries colour along', () => {
    const a = picture(20, 20, (x) => (x < 10 ? 0 : 200));
    soften(a, 10, 10, 6);
    expect(a.data[(10 * 20 + 10) * 4]).toBeLessThan(200);
    expect(a.data[(10 * 20 + 9) * 4]).toBeGreaterThan(0);
    const b = picture(20, 20, (x) => (x < 10 ? 0 : 200));
    smudge(b, 11, 10, 5, 3, 0);
    expect(b.data[(10 * 20 + 11) * 4]).toBeLessThan(200);
    expect(b.data[0]).toBe(0);
  });
  it('levels stretch the range and a vignette darkens corners only', () => {
    const p = picture(9, 9, () => 100);
    develop(p.data, 9, 9, { ...NEUTRAL, black: 100 });
    expect(p.data[0]).toBe(0);
    const q = picture(9, 9, () => 200);
    develop(q.data, 9, 9, { ...NEUTRAL, vignette: 100 });
    expect(q.data[0]).toBeLessThan(120);
    expect(q.data[(4 * 9 + 4) * 4]).toBe(200);
  });
  it('counts brightness for a histogram', () => {
    const h = histogram(picture(4, 1, (x) => (x < 3 ? 0 : 255)).data);
    expect([h.length, h[0], h[255]]).toEqual([256, 3, 1]);
  });
});

describe('tracing a picture into shapes', () => {
  it('outlines each dark area with few points', () => {
    const p = picture(20, 12, (x, y) => ((x > 1 && x < 8 && y > 1 && y < 9) || (x > 11 && x < 18 && y > 3 && y < 7) ? 0 : 255));
    const rings = traceOutlines(p, 128);
    expect(rings).toHaveLength(2);
    expect(rings.every((r) => r.length <= 6)).toBe(true);
    expect(Math.min(...rings.flat().map((q) => q.x))).toBe(2);
  });
});

describe('knife', () => {
  it('splits a drawn stroke where the cut crosses it', () => {
    const stroke = createObj('path', { x: 0, y: 0, width: 100, height: 1, points: [[0, 0, 0.5], [1, 0, 0.5]] });
    const pieces = cutStroke(stroke, { x: 50, y: -10 }, { x: 50, y: 10 });
    expect(pieces).toHaveLength(2);
    expect(pieces[0].width).toBeCloseTo(50);
    expect(cutStroke(stroke, { x: 200, y: -1 }, { x: 200, y: 1 })).toHaveLength(0);
  });
  it('cuts a shape in two along the line', async () => {
    const box = createObj('rect', { x: 0, y: 0, width: 100, height: 60, fill: '#ff0000' });
    const next = (await knife(cmd.addObj(createPage(), box), { x: 40, y: -20 }, { x: 40, y: 90 }))!;
    const widths = next.order.map((i) => Math.round(next.objects[i].width)).sort((a, b) => a - b);
    expect(widths).toEqual([40, 60]);
    expect(next.objects[next.order[0]].fill).toBe('#ff0000');
  });
});
