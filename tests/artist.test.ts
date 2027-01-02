import { describe, expect, it } from 'vitest';
import { develop, NEUTRAL, cleanLook } from '../src/model/develop';
import { figureObjects, POSES, reach } from '../src/model/figure';
import { fisheyeLines } from '../src/model/fisheye';

describe('artist helpers', () => {
  it('draws fisheye curves that stay inside the circle and meet at the poles', () => {
    const lines = fisheyeLines(100, 7);
    expect(lines.length).toBeGreaterThan(10);
    for (const l of lines) for (const p of l) expect(Math.hypot(p.x, p.y)).toBeLessThanOrEqual(100.001);
    expect(lines[0][0].y).toBeCloseTo(-100);
    expect(lines[0].at(-1)!.y).toBeCloseTo(100);
  });
  it('maps shadows, middles and highlights to the chosen colours', () => {
    const data = new Uint8ClampedArray([0, 0, 0, 255, 128, 128, 128, 255, 255, 255, 255, 255]);
    develop(data, 3, 1, { ...NEUTRAL, mapAmount: 100, gradient: ['#ff0000', '#00ff00', '#0000ff'] });
    expect([data[0], data[1], data[2]]).toEqual([255, 0, 0]);
    expect(data[5]).toBeGreaterThan(250);
    expect([data[8], data[9], data[10]]).toEqual([0, 0, 255]);
    expect(cleanLook({ ...NEUTRAL, mapAmount: 50, gradient: ['#ff0000', 'nonsense', '#0000ff'] }).gradient).toBeUndefined();
  });
  it('turns the mannequin away by narrowing it about its hips', () => {
    const wide = (turn: number) => {
      const xs = figureObjects(POSES.Standing, { x: 0, y: 0 }, 300, turn).flatMap((o) => [o.x, o.x + o.width]);
      return Math.max(...xs) - Math.min(...xs);
    };
    expect(wide(75)).toBeLessThan(wide(0) * 0.8);
  });
  it('points a limb at where it is dragged', () => {
    expect(reach({ x: 0, y: 0 }, { x: 0, y: 10 })).toBe(0);
    expect(reach({ x: 0, y: 0 }, { x: 10, y: 0 })).toBe(90);
    expect(reach({ x: 0, y: 0 }, { x: -10, y: 0 })).toBe(-90);
  });
});
