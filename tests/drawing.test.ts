import { describe, expect, it } from 'vitest';
import { fillAt, regionAt } from '../src/model/bucket';
import { createObj, createPage } from '../src/model/factory';
import { mirrors } from '../src/model/symmetry';
import * as cmd from '../src/store/commands';

describe('symmetry drawing', () => {
  const stroke = [[10, 20, 0.5], [30, 20, 0.7]];
  it('mirrors a stroke across upright, level and both axes, keeping pressure', () => {
    expect(mirrors(stroke, 'off', { x: 0, y: 0 })).toEqual([]);
    expect(mirrors(stroke, 'x', { x: 0, y: 0 })).toEqual([[[-10, 20, 0.5], [-30, 20, 0.7]]]);
    expect(mirrors(stroke, 'both', { x: 0, y: 0 })).toHaveLength(3);
  });
  it('turns copies evenly round the centre for a mandala', () => {
    const copies = mirrors([[10, 0, 0.5]], '6', { x: 0, y: 0 });
    expect(copies).toHaveLength(5);
    expect(copies[2][0][0]).toBeCloseTo(-10);
  });
});

describe('fill bucket', () => {
  it('fills the topmost closed shape under the pointer, even when it has no fill yet', () => {
    const under = createObj('rect', { x: 0, y: 0, width: 100, height: 100 });
    const over = createObj('ellipse', { x: 20, y: 20, width: 40, height: 40, fill: null });
    const page = cmd.addObj(cmd.addObj(createPage(), under), over);
    expect(regionAt(page, { x: 40, y: 40 })).toBe(over.id);
    expect(regionAt(page, { x: 22, y: 22 })).toBe(under.id);
    expect(fillAt(page, { x: 40, y: 40 }, '#ff0000')!.objects[over.id].fill).toBe('#ff0000');
    expect(fillAt(page, { x: 500, y: 500 }, '#ff0000')).toBeNull();
  });
  it('puts colour behind a drawing whose ends meet', () => {
    const loop = createObj('path', { x: 0, y: 0, width: 100, height: 100, points: [[0, 0, 0.5], [1, 0, 0.5], [1, 1, 0.5], [0, 1, 0.5], [0.02, 0.02, 0.5]] });
    const page = cmd.addObj(createPage(), loop);
    const next = fillAt(page, { x: 50, y: 50 }, '#00ff00')!;
    expect(next.order).toHaveLength(2);
    expect(next.objects[next.order[0]].type).toBe('vector');
    expect(next.objects[next.order[0]].fill).toBe('#00ff00');
  });
});
