import { describe, expect, it } from 'vitest';
import { applyAction, cleanAction, recordAction } from '../src/model/actions';
import { createObj } from '../src/model/factory';

const box = (p = {}) => createObj('rect', { x: 10, y: 10, width: 100, height: 50, ...p });

describe('recorded actions', () => {
  it('replays the change on another object, relative to its own size and place', () => {
    const before = box(), after = { ...before, x: 30, width: 200, fill: '#ff0000', opacity: 0.5 };
    const action = recordAction('Mine', before, after)!;
    const out = applyAction(box({ x: 500, width: 10 }), action);
    expect([out.x, out.width, out.fill, out.opacity]).toEqual([520, 20, '#ff0000', 0.5]);
  });
  it('records nothing when nothing changed', () => {
    const o = box();
    expect(recordAction('None', o, o)).toBeNull();
  });
  it('throws away unsafe saved values', () => {
    const a = cleanAction({ name: 'x', set: { fill: 'url(javascript:1)', opacity: 7, assetId: 'z' }, dx: 'far', sx: -3 });
    expect(a!.set.fill).not.toContain('url');
    expect(a!.set.opacity).toBe(1);
    expect(a!.set).not.toHaveProperty('assetId');
    expect([a!.dx, a!.sx]).toEqual([0, 1]);
    expect(cleanAction(null)).toBeNull();
  });
});
