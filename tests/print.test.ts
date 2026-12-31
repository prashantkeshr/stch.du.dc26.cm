import { describe, expect, it } from 'vitest';
import { MM, plate, sheets, type PrintOptions } from '../src/model/print';

const opt: PrintOptions = { paper: 'a4', orientation: 'auto', margin: 10, scale: 'fit', percent: 100, overlap: 10, marks: false, bleed: 0 };
const box = { x: 0, y: 0, width: 800, height: 400 };

describe('print layout', () => {
  it('fits one sheet, turned to suit the drawing, and centres it', () => {
    const [s, ...rest] = sheets(box, opt);
    expect(rest).toHaveLength(0);
    expect([s.width, s.height]).toEqual([297, 210]);
    expect(s.at.w).toBeCloseTo(277);
    expect(s.at.x).toBeCloseTo(10);
    expect(s.at.y).toBeCloseTo((210 - s.at.h) / 2);
    expect(s.clip).toEqual(box);
  });
  it('prints at true size: 96 canvas pixels to the inch', () => {
    const [s] = sheets({ x: 5, y: 5, width: 96, height: 96 }, { ...opt, scale: 'percent' });
    expect(s.at.w).toBeCloseTo(25.4);
    expect(MM * 96).toBeCloseTo(25.4);
  });
  it('splits what is too large over overlapping sheets that cover it all', () => {
    const list = sheets(box, { ...opt, scale: 'percent', percent: 300, orientation: 'portrait' });
    expect(list.length).toBeGreaterThan(1);
    expect(list[0].cols * list[0].rows).toBe(list.length);
    const last = list[list.length - 1];
    expect(last.clip.x + last.clip.width).toBeCloseTo(800);
    expect(last.clip.y + last.clip.height).toBeCloseTo(400);
    expect(list[1].clip.x).toBeLessThan(list[0].clip.x + list[0].clip.width);
  });
  it('leaves room for crop marks and bleed', () => {
    const [s] = sheets(box, { ...opt, marks: true, bleed: 3 });
    expect(s.at.x).toBeCloseTo(10 + 7 + 3);
  });
  it('refuses a job of hundreds of sheets', () => {
    expect(() => sheets(box, { ...opt, scale: 'percent', percent: 5000 })).toThrow(/sheets/);
  });
  it('separates a colour into ink plates, black ink being dark', () => {
    expect([0, 1, 2, 3].map((i) => plate(0, 0, 0, i))).toEqual([255, 255, 255, 0]);
    expect(plate(0, 255, 255, 0)).toBe(0);
    expect(plate(255, 255, 255, 3)).toBe(255);
  });
});
