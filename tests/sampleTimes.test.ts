import { describe, expect, it } from 'vitest';
import { sampleTimes } from '../src/model/animation';

describe('which moments of a video become frames', () => {
  it('takes eight a second', () => {
    expect(sampleTimes(0.5)).toEqual([0, 0.125, 0.25, 0.375]);
  });
  it('spreads a long video over sixty frames at most', () => {
    const t = sampleTimes(120);
    expect(t.length).toBe(60);
    expect(t[59]).toBe(118);
  });
  it('still gives the first moment of something very short or unmeasured', () => {
    expect(sampleTimes(0)).toEqual([0]);
    expect(sampleTimes(NaN)).toEqual([0]);
  });
});
