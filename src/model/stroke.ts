import type { Point } from './types';

export type Brush = 'pen' | 'brush' | 'calligraphy' | 'marker' | 'taper' | 'pencil' | 'crayon' | 'airbrush' | 'neon' | 'beads' | 'shadow' | 'outlined' | 'glitter';
export const BRUSHES: [Brush, string][] = [['pen', 'Pen'], ['brush', 'Brush (pressure)'], ['calligraphy', 'Calligraphy'], ['marker', 'Marker'], ['taper', 'Tapered ink'], ['pencil', 'Pencil grain'], ['crayon', 'Crayon'], ['airbrush', 'Airbrush'], ['neon', 'Neon glow'], ['beads', 'Dotted beads'], ['shadow', 'Drop shadow'], ['outlined', 'Outlined'], ['glitter', 'Glitter']];

/** One pass of a textured brush: width and offset scale with the stroke, `color` overrides the ink. */
export interface Layer { width: number; alpha: number; dx: number; dy: number; color?: string; dash?: number[] }
const pass = (width: number, alpha: number, dx = 0, dy = 0, extra: Partial<Layer> = {}): Layer => ({ width, alpha, dx, dy, ...extra });

export function strokeLayers(brush: Brush | undefined, w: number): Layer[] | null {
  switch (brush) {
    case 'pencil': return [pass(w * 0.8, 0.55), pass(w * 0.45, 0.45, w * 0.35, -w * 0.2), pass(w * 0.25, 0.35, -w * 0.3, w * 0.25)];
    case 'crayon': return [pass(w, 0.55, 0, 0, { dash: [w * 1.6, w * 0.3] }), pass(w * 0.9, 0.4, w * 0.25, w * 0.2, { dash: [w * 0.9, w * 0.6] }), pass(w * 0.6, 0.45, -w * 0.3, -w * 0.15)];
    case 'airbrush': return [pass(w * 3, 0.07), pass(w * 2.2, 0.1), pass(w * 1.5, 0.16), pass(w * 0.8, 0.25)];
    case 'neon': return [pass(w * 3.2, 0.14), pass(w * 1.8, 0.35), pass(w, 1), pass(w * 0.35, 0.95, 0, 0, { color: '#ffffff' })];
    case 'beads': return [pass(w * 1.4, 1, 0, 0, { dash: [0.1, w * 2.2] })];
    case 'shadow': return [pass(w, 0.28, w * 0.8, w * 0.8, { color: '#10121e' }), pass(w, 1)];
    case 'outlined': return [pass(w * 2.2, 1), pass(w * 1.1, 1, 0, 0, { color: '#ffffff' })];
    case 'glitter': return [pass(w, 0.85), pass(w * 0.7, 1, w * 0.5, -w * 0.4, { color: '#ffffff', dash: [0.1, w * 3] }), pass(w * 0.45, 0.9, -w * 0.6, w * 0.5, { dash: [0.1, w * 2] }), pass(w * 0.35, 1, -w * 0.1, w * 0.1, { color: '#fff4b8', dash: [0.1, w * 4.3] })];
    default: return null;
  }
}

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
