import { describe, expect, it } from 'vitest';
import { cleanInput, penButtons, pressureCurve, tapGesture, tilted } from '../src/model/input';

describe('pen and touch', () => {
  it('softens or firms the pressure without moving the ends', () => {
    expect(pressureCurve(0.5, 0)).toBeCloseTo(0.5);
    expect(pressureCurve(0.5, 100)).toBeGreaterThan(0.7);
    expect(pressureCurve(0.5, -100)).toBeLessThan(0.3);
    expect([pressureCurve(0, 60), pressureCurve(1, -60)]).toEqual([0, 1]);
  });
  it('knows the eraser end and the side button', () => {
    expect(penButtons(5, 32)).toBe('erase');
    expect(penButtons(0, 3)).toBe('pan');
    expect(penButtons(0, 1)).toBe('draw');
  });
  it('presses harder when the pen leans', () => {
    expect(tilted(0.4, 0, 0)).toBeCloseTo(0.4);
    expect(tilted(0.4, 60, 0)).toBeGreaterThan(0.6);
    expect(tilted(0.9, 60, 60)).toBe(1);
  });
  it('reads a quick still two or three finger tap', () => {
    expect(tapGesture({ fingers: 2, ms: 180, moved: 4 })).toBe('undo');
    expect(tapGesture({ fingers: 3, ms: 180, moved: 4 })).toBe('redo');
    expect(tapGesture({ fingers: 2, ms: 600, moved: 4 })).toBeNull();
    expect(tapGesture({ fingers: 2, ms: 100, moved: 40 })).toBeNull();
  });
  it('keeps only sensible saved settings', () => {
    expect(cleanInput({ softness: 500, penOnly: true, tilt: 'x' })).toEqual({ softness: 100, penOnly: true, tilt: true, taps: true });
    expect(cleanInput(null)).toEqual({ softness: 0, penOnly: false, tilt: true, taps: true });
  });
});
