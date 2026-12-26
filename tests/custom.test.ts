import { describe, expect, it } from 'vitest';
import { accentVars, cleanUi } from '../src/ui/custom';

describe('personal settings', () => {
  it('derives a readable accent set from one colour', () => {
    const light = accentVars('#ffd84d');
    expect(light['--ink']).toBe('#ffd84d');
    expect(light['--on-ink']).toBe('#111111');
    expect(accentVars('#1d2a75')['--on-ink']).toBe('#ffffff');
    expect(accentVars(undefined)).toEqual({});
  });
  it('accepts only settings it understands', () => {
    expect(cleanUi({ accent: 'url(x)', hidden: ['star', 5], side: 'up', quick: { '1': 'Check board', z: 'x' } }))
      .toEqual({ hidden: ['star'], quick: { '1': 'Check board' } });
  });
});
