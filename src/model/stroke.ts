import type { Point } from './types';

export type Brush = 'pen' | 'brush' | 'calligraphy' | 'marker' | 'taper';
export const BRUSHES: [Brush, string][] = [['pen', 'Pen'], ['brush', 'Brush (pressure)'], ['calligraphy', 'Calligraphy'], ['marker', 'Marker'], ['taper', 'Tapered ink']];

const NIB = -Math.PI / 4;

/** Filled outline for brushes whose width varies; null means "draw as a plain stroked line". */
export function strokeOutline(pts: { x: number; y: number; p: number }[], width: number, brush: Brush | undefined): Point[] | null {
  if ((brush !== 'brush' && brush !== 'calligraphy' && brush !== 'taper') || pts.length < 2) return null;
  const left: Point[] = [], right: Point[] = [], halves: number[] = [], dirs: number[] = [];
  pts.forEach((q, i) => {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    const dir = Math.atan2(b.y - a.y, b.x - a.x);
    const half = (width / 2) * (brush === 'brush' ? 0.25 + 1.5 * q.p
      : brush === 'taper' ? Math.max(0.08, 1.4 * Math.sin((Math.PI * i) / (pts.length - 1)) ** 0.6)
      : 0.15 + 1.6 * Math.abs(Math.sin(dir - NIB)));
    const nx = -Math.sin(dir) * half, ny = Math.cos(dir) * half;
    left.push({ x: q.x + nx, y: q.y + ny });
    right.push({ x: q.x - nx, y: q.y - ny });
    halves.push(half);
    dirs.push(dir);
  });
  const cap = (i: number, from: number) => Array.from({ length: 5 }, (_, k) => {
    const a = from - ((k + 1) * Math.PI) / 6;
    return { x: pts[i].x + Math.cos(a) * halves[i], y: pts[i].y + Math.sin(a) * halves[i] };
  });
  const end = pts.length - 1;
  return [...left, ...cap(end, dirs[end] + Math.PI / 2), ...right.reverse(), ...cap(0, dirs[0] - Math.PI / 2)];
}
