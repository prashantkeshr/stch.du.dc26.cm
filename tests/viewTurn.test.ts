import { describe, expect, it } from 'vitest';
import { twistGesture } from '../src/model/input';

describe('two fingers: zoom or turn', () => {
  it('stays a zoom once the fingers have spread or closed, however far they drift round', () => {
    expect(twistGesture('open', 2, 1.2)).toBe('zoom');
    expect(twistGesture('open', 30, 0.7)).toBe('zoom');
    expect(twistGesture('zoom', 60, 1)).toBe('zoom');
  });
  it('turns only on a clear twist made without zooming, and then keeps turning', () => {
    expect(twistGesture('open', 12, 1.05)).toBe('open');
    expect(twistGesture('open', -22, 1.05)).toBe('turn');
    expect(twistGesture('turn', 3, 1.6)).toBe('turn');
  });
});
