import { describe, expect, it } from 'vitest';
import { describeSelection, nextObject } from '../src/model/a11y';
import { cleanUi } from '../src/ui/custom';
import { createObj } from '../src/model/factory';
import type { Page } from '../src/model/types';

const page = (): Page => {
  const a = { ...createObj('rect', { x: 0, y: 0, width: 100, height: 50 }), id: 'a', name: 'Box' };
  const b = { ...createObj('rect', { x: 200, y: 10, width: 40, height: 40 }), id: 'b', name: 'Other', locked: true };
  const c = { ...createObj('ellipse', { x: 5, y: 300, width: 20, height: 20 }), id: 'c', name: 'Dot' };
  return { id: 'p', name: 'Page 1', background: null, objects: { a, b, c }, order: ['a', 'b', 'c'] };
};

describe('keyboard and screen reader access', () => {
  it('steps through objects that can be selected and stops at either end', () => {
    expect(nextObject(page(), null, 1)).toBe('a');
    expect(nextObject(page(), 'a', 1)).toBe('c');
    expect(nextObject(page(), 'c', 1)).toBeNull();
    expect(nextObject(page(), null, -1)).toBe('c');
    expect(nextObject(page(), 'a', -1)).toBeNull();
  });
  it('says what is selected and where it is', () => {
    expect(describeSelection(page(), ['c'])).toBe('Dot, ellipse, 3 of 3. At 5, 300, 20 by 20.');
    expect(describeSelection(page(), ['a', 'c'])).toBe('2 objects selected.');
    expect(describeSelection(page(), [])).toBe('Nothing selected.');
  });
  it('keeps only known contrast and size settings', () => {
    expect(cleanUi({ contrast: 'high', size: 'larger' })).toEqual({ contrast: 'high', size: 'larger' });
    expect(cleanUi({ contrast: 'x', size: 3 })).toEqual({});
  });
});
