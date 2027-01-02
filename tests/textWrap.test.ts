import { describe, expect, it } from 'vitest';
import { createObj, textStyle } from '../src/model/factory';
import { holesFor } from '../src/model/textWrap';
import { placeLines } from '../src/render/text';
import * as cmd from '../src/store/commands';
import type { Page } from '../src/model/types';

const measure = (s: string) => s.length * 10;
const words = 'aaaa bbbb cccc dddd eeee ffff gggg hhhh';
const style = (holes?: { x: number; y: number; width: number; height: number }[]) => ({ ...textStyle(), content: words, size: 10, lineHeight: 1, letterSpacing: 0, holes });

describe('text that wraps around what sits on it', () => {
  it('takes the wider side of a thing in the way, and the full width again below it', () => {
    const lines = placeLines(style([{ x: 0, y: 0, width: 120, height: 20 }]), 200, measure);
    expect(lines.slice(0, 2).map((l) => [l.left, l.width, l.text])).toEqual([[120, 80, 'aaaa'], [120, 80, 'bbbb']]);
    expect([lines[2].left, lines[2].width, lines[2].text]).toEqual([0, 200, 'cccc dddd eeee ffff']);
  });

  it('steps past a thing that leaves no room beside it', () => {
    const lines = placeLines(style([{ x: -5, y: 0, width: 400, height: 20 }]), 200, measure);
    expect(lines.slice(0, 2).map((l) => l.text)).toEqual(['', '']);
    expect(lines[2].text).toBe('aaaa bbbb cccc dddd');
    expect(lines.map((l) => l.text).join(' ').trim()).toBe(words);
  });

  it('counts only what is drawn above the text and reaches into it', () => {
    const text = createObj('text', { x: 100, y: 100, width: 200, height: 100, text: { ...textStyle(), content: words, wrapAround: true } });
    const under = createObj('rect', { x: 100, y: 100, width: 50, height: 50 });
    const over = createObj('rect', { x: 120, y: 110, width: 40, height: 30 });
    const away = createObj('rect', { x: 900, y: 900, width: 40, height: 30 });
    const page = [under, text, over, away].reduce((p, o) => cmd.addObj(p, o), { id: 'p', name: 'p', objects: {}, order: [] } as unknown as Page);
    expect(holesFor(page, text.id)).toEqual([{ x: 12, y: 2, width: 56, height: 46 }]);
  });
});

describe('wrapping in columns and on turned text', () => {
  it('fills a column to the height of the box before starting the next, going round what is in each', () => {
    // two columns 95 wide with a gap of 10; the thing sits at the top of the second
    const t = { ...style([{ x: 105, y: 0, width: 95, height: 10 }]), columns: 2, boxHeight: 30 };
    const lines = placeLines(t, 200, measure);
    expect(lines.slice(0, 3).map((l) => [l.left, l.top])).toEqual([[0, 0], [0, 10], [0, 20]]);
    expect(lines[3].text).toBe('');
    expect([lines[4].left, lines[4].top]).toEqual([105, 10]);
    expect(lines.map((l) => l.text).filter(Boolean).join(' ')).toBe(words);
  });

  it('measures what is in the way from the turned box’s own corner', () => {
    const text = createObj('text', { x: 0, y: 0, width: 200, height: 100, rotation: 180, text: { ...textStyle(), content: words, wrapAround: true } });
    const over = createObj('rect', { x: 10, y: 10, width: 40, height: 20 });
    const page = [text, over].reduce((p, o) => cmd.addObj(p, o), { id: 'p', name: 'p', objects: {}, order: [] } as unknown as Page);
    // turned half way round, the top left of the board is the bottom right of the box
    expect(holesFor(page, text.id)).toEqual([{ x: 142, y: 62, width: 56, height: 36 }]);
  });
});
