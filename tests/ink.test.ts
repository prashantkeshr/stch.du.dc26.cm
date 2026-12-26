import { describe, expect, it } from 'vitest';
import { createObj, createPage } from '../src/model/factory';
import { GLYPHS } from '../src/model/handwriting';
import { inkToText, isScribble, scratchedOut } from '../src/model/ink';
import { warp } from '../src/model/warp';
import * as cmd from '../src/store/commands';

/** Pen strokes for one printed letter at a place on the page. */
const letter = (char: string, left: number, top: number) => GLYPHS[char][0].map((s) => {
  const pts = s.map(([x, y]) => ({ x: left + x * 56, y: top + y * 80 }));
  const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
  const box = { x: Math.min(...xs), y: Math.min(...ys), width: Math.max(...xs) - Math.min(...xs), height: Math.max(...ys) - Math.min(...ys) };
  return createObj('path', { ...box, points: pts.map((p) => [box.width ? (p.x - box.x) / box.width : 0, box.height ? (p.y - box.y) / box.height : 0, 0.5]) });
});

describe('pen strokes to typed text', () => {
  it('replaces the strokes with words, one line per row of writing', () => {
    const strokes = [...letter('H', 0, 0), ...letter('L', 70, 0), ...letter('T', 0, 200), ...letter('O', 70, 200)];
    let page = createPage();
    for (const s of strokes) page = cmd.addObj(page, s);
    const made = inkToText(page, strokes.map((s) => s.id))!;
    expect(made.page.order).toEqual([made.id]);
    expect(made.page.objects[made.id].text!.content).toBe('hl\nto');
  });
  it('does nothing without strokes', () => {
    expect(inkToText(createPage(), [])).toBeNull();
  });
});

describe('scribble to delete', () => {
  const zigzag = Array.from({ length: 9 }, (_, i) => ({ x: i % 2 ? 100 : 0, y: i * 4 }));
  it('tells a scribble from writing', () => {
    expect(isScribble(zigzag)).toBe(true);
    expect(isScribble([{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }])).toBe(false);
  });
  it('picks only the drawings the scribble covers', () => {
    const under = createObj('path', { x: 20, y: 5, width: 40, height: 20, points: [[0, 0, 0.5], [1, 1, 0.5]] });
    const away = createObj('path', { x: 300, y: 300, width: 40, height: 20, points: [[0, 0, 0.5], [1, 1, 0.5]] });
    const shape = createObj('rect', { x: 20, y: 5, width: 40, height: 20 });
    let page = createPage();
    for (const o of [under, away, shape]) page = cmd.addObj(page, o);
    expect(scratchedOut(page, zigzag)).toEqual([under.id]);
  });
});

describe('straightening a photographed page', () => {
  /** A 4 by 4 picture whose red channel is the column number. */
  const src = Uint8ClampedArray.from({ length: 64 }, (_, i) => (i % 4 === 0 ? ((i >> 2) % 4) * 60 : 255));
  it('keeps the picture when the corners are its own', () => {
    expect(warp(src, 4, 4, [[0, 0], [3, 0], [3, 3], [0, 3]], 4, 4)).toEqual(src);
  });
  it('stretches the chosen four corners to the whole result', () => {
    const out = warp(src, 4, 4, [[1, 0], [2, 0], [2, 3], [1, 3]], 4, 4);
    expect(out[0]).toBe(60);
    expect(out[12]).toBe(120);
  });
});
