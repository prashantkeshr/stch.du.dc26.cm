import { describe, expect, it } from 'vitest';
import { chartObjects, parseData } from '../src/model/chart';
import { createObj, createPage, textStyle } from '../src/model/factory';
import { resizeCopy } from '../src/model/resize';
import * as cmd from '../src/store/commands';

describe('charts', () => {
  it('reads labels and numbers from typed or pasted rows', () => {
    expect(parseData('Apples, 4\nPears\t2.5\n\nnot a number\nPlums; 1,200')).toEqual([['Apples', 4], ['Pears', 2.5], ['Plums', 1200]]);
  });
  it('draws columns whose heights follow the numbers', () => {
    const made = chartObjects([['A', 1], ['B', 2]], 'column', { x: 0, y: 0, width: 400, height: 300 });
    const bars = made.filter((o) => o.name.startsWith('Bar'));
    expect(bars).toHaveLength(2);
    expect(bars[1].height).toBeCloseTo(bars[0].height * 2);
    expect(made.every((o) => o.x >= -1 && o.x + o.width <= 401)).toBe(true);
  });
  it('draws one slice per row in a pie, and a line through the points', () => {
    const box = { x: 0, y: 0, width: 400, height: 300 };
    expect(chartObjects([['A', 3], ['B', 1]], 'pie', box).filter((o) => o.name.startsWith('Slice'))).toHaveLength(2);
    expect(chartObjects([['A', 3], ['B', 1], ['C', 2]], 'line', box).some((o) => o.name === 'Line')).toBe(true);
  });
});

describe('resizing to another format', () => {
  it('copies the frame at the new size, keeping the content in proportion and centred', () => {
    const frame = createObj('frame', { x: 0, y: 0, width: 100, height: 100, children: [] });
    const box = createObj('rect', { x: 25, y: 25, width: 50, height: 50, text: textStyle({ content: 'a', size: 10 }) });
    let page = cmd.addObj(createPage(), frame);
    page = cmd.addObj(page, box, frame.id);
    const { page: next, id } = resizeCopy(page, frame.id, 200, 400, 'Story');
    const copy = next.objects[id];
    expect([copy.width, copy.height, copy.name]).toEqual([200, 400, 'Story']);
    expect(copy.x).toBeGreaterThan(100);
    const inner = next.objects[copy.children![0]];
    expect(inner.width).toBe(100);
    expect(inner.x - copy.x).toBe(50);
    expect(inner.y - copy.y).toBe(150);
    expect(next.objects[box.id].width).toBe(50);
  });
});
