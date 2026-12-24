import { describe, expect, it } from 'vitest';
import { createObj } from '../src/model/factory';
import { detail, readable } from '../src/render/detail';

describe('drawing large boards zoomed out', () => {
  it('drops fine detail only once it is too small to see', () => {
    const o = createObj('rect', { width: 100, height: 80 });
    expect([detail(o, undefined), detail(o, 1), detail(o, 0.1)]).toEqual([true, true, false]);
    expect([readable(16, undefined), readable(16, 0.5), readable(16, 0.1)]).toEqual([true, true, false]);
  });
});
