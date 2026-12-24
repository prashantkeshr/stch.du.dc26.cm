import type { Gradient, Obj, Point } from './types';

/** Start and end of a linear gradient that just covers the box at `angle` degrees. */
export function gradientLine(o: { x: number; y: number; width: number; height: number }, angle: number): [Point, Point] {
  const a = (angle * Math.PI) / 180, cos = Math.cos(a), sin = Math.sin(a);
  const half = (Math.abs(o.width * cos) + Math.abs(o.height * sin)) / 2;
  const cx = o.x + o.width / 2, cy = o.y + o.height / 2;
  return [{ x: cx - cos * half, y: cy - sin * half }, { x: cx + cos * half, y: cy + sin * half }];
}

export const radialRadius = (o: Obj) => Math.max(o.width, o.height) / 2;
export const defaultGradient = (from: string): Gradient => ({ type: 'linear', angle: 90, stops: [{ at: 0, color: from }, { at: 1, color: '#2f4fe0' }] });
