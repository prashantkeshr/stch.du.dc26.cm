import { describe, expect, it } from 'vitest';
import { POSES, figureObjects, headObjects } from '../src/model/figure';

describe('figure and head references', () => {
  it('builds a posed figure whose limbs follow the angles', () => {
    const at = { x: 0, y: 0 };
    const stand = figureObjects(POSES.Standing, at, 400), wave = figureObjects(POSES.Waving, at, 400);
    expect(stand.length).toBe(wave.length);
    const top = (list: typeof stand, name: string) => list.find((o) => o.name === name)!.y;
    expect(top(wave, 'Right forearm')).toBeLessThan(top(stand, 'Right forearm'));
    const bottom = Math.max(...stand.map((o) => o.y + o.height)), head = Math.min(...stand.map((o) => o.y));
    expect(Math.round(bottom - head)).toBeGreaterThan(340);
    expect(Math.round(bottom - head)).toBeLessThan(440);
  });
  it('turns the head guide: the centre line moves to the side', () => {
    const middle = (yaw: number) => { const line = headObjects(yaw, 0, { x: 0, y: 0 }, 100).find((o) => o.name === 'Centre line')!; return line.x + line.width / 2; };
    expect(Math.abs(middle(0))).toBeLessThan(2);
    expect(middle(45)).toBeGreaterThan(20);
  });
});
