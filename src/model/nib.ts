// A custom brush: an oval tip stamped along the stroke.
import type { Point } from './types';

export interface Nib { spacing: number; roundness: number; angle: number; scatter: number }

const clamp = (v: unknown, lo: number, hi: number, d: number) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, v as number)) : d);
export const cleanNib = (raw: unknown): Nib => {
  const r = (raw ?? {}) as Partial<Nib>;
  return { spacing: clamp(r.spacing, 0.1, 4, 0.3), roundness: clamp(r.roundness, 0.05, 1, 1), angle: clamp(r.angle, -180, 180, 0), scatter: clamp(r.scatter, 0, 3, 0) };
};

/** SVG path data for all the stamps. Scatter is repeatable, so redraws do not shimmer. */
export function nibPath(line: Point[], width: number, nib: Nib): string {
  const { spacing, roundness, angle, scatter } = cleanNib(nib);
  const gap = Math.max(0.5, width * spacing), rx = width / 2, ry = rx * roundness;
  const a = (angle * Math.PI) / 180, ex = Math.cos(a) * rx, ey = Math.sin(a) * rx;
  let d = '', n = 0, carry = 0;
  const stamp = (x: number, y: number) => {
    const j = (k: number) => (((Math.sin((n + k) * 12.9898) * 43758.5453) % 1) * scatter * width);
    const cx = x + (scatter ? j(1) : 0), cy = y + (scatter ? j(2) : 0);
    const arc = `A${rx.toFixed(2)} ${ry.toFixed(2)} ${angle} 1 0`;
    d += `M${(cx - ex).toFixed(2)} ${(cy - ey).toFixed(2)}${arc} ${(cx + ex).toFixed(2)} ${(cy + ey).toFixed(2)}${arc} ${(cx - ex).toFixed(2)} ${(cy - ey).toFixed(2)}Z`;
    n++;
  };
  if (line.length) stamp(line[0].x, line[0].y);
  for (let i = 1; i < line.length && n < 4000; i++) {
    const p = line[i - 1], q = line[i], len = Math.hypot(q.x - p.x, q.y - p.y);
    let at = gap - carry;
    for (; at <= len && n < 4000; at += gap) stamp(p.x + ((q.x - p.x) * at) / len, p.y + ((q.y - p.y) * at) / len);
    carry = len - (at - gap);
  }
  return d;
}
