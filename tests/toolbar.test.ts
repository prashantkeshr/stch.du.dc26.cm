import { describe, expect, it } from 'vitest';
import { arrange, columnsFor, moveOnto, step } from '../src/model/toolbar';
import { PHONE, inRail, MODES } from '../src/model/modes';
import { cleanUi } from '../src/ui/custom';

const base = [['a', 'b'], ['c', 'd']];

describe('toolbar order', () => {
  it('keeps a saved order, drops unknown names and adds new ones to their own group', () => {
    expect(arrange(base)).toEqual(base);
    expect(arrange(base, [['b', 'gone'], ['a', 'c']])).toEqual([['b'], ['a', 'c', 'd']]);
  });
  it('moves a tool onto another, in either direction', () => {
    expect(moveOnto(base, 'a', 'd')).toEqual([['b'], ['c', 'd', 'a']]);
    expect(moveOnto(base, 'd', 'a')).toEqual([['d', 'a', 'b'], ['c']]);
  });
  it('steps up and down, crossing into the next group', () => {
    expect(step(base, 'c', -1)).toEqual([['a', 'b', 'c'], ['d']]);
    expect(step(base, 'b', 1)).toEqual([['a'], ['b', 'c', 'd']]);
    expect(step(base, 'a', -1)).toEqual(base);
  });
  it('takes as many columns as it needs to stay in view, from two up to four', () => {
    expect(columnsFor([3, 6, 6, 5], 1000)).toBe(2);
    expect(columnsFor([3, 6, 6, 5, 6, 8, 8, 8], 750)).toBe(3);
    expect(columnsFor([3, 6, 6, 5, 6, 8, 8, 8], 400)).toBe(4);
  });
  it('gives each mode a phone bar of its own, from tools that mode has', () => {
    for (const mode of MODES) for (const id of PHONE[mode]) expect(inRail(mode, id), `${mode} ${id}`).toBe(true);
    expect(PHONE.sketch).not.toEqual(PHONE.studio);
  });
  it('remembers columns and order, and ignores nonsense', () => {
    expect(cleanUi({ columns: 1, bar: [['b'], ['a', 3]] })).toMatchObject({ columns: 1, bar: [['b'], ['a']] });
    expect(cleanUi({ columns: 9, bar: 'x' })).toEqual({});
  });
});
