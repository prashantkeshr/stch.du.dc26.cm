import type { Point } from './types';

/** The canvas transform [a, b, c, d, e, f] that carries one triangle onto another. */
export function affine(from: Point[], to: Point[]): [number, number, number, number, number, number] {
  const [p, q, r] = from, det = (q.x - p.x) * (r.y - p.y) - (r.x - p.x) * (q.y - p.y) || 1e-9;
  const solve = (u: number, v: number, w: number) => {
    const a = ((v - u) * (r.y - p.y) - (w - u) * (q.y - p.y)) / det;
    const c = ((w - u) * (q.x - p.x) - (v - u) * (r.x - p.x)) / det;
    return [a, c, u - a * p.x - c * p.y];
  };
  const [a, c, e] = solve(to[0].x, to[1].x, to[2].x), [b, d, f] = solve(to[0].y, to[1].y, to[2].y);
  return [a, b, c, d, e, f].map((n) => n + 0) as [number, number, number, number, number, number];
}

/** An n by n grid of points over a rectangle, row by row. */
export const grid = (width: number, height: number, n: number): Point[] =>
  Array.from({ length: n * n }, (_, i) => ({ x: ((i % n) * width) / (n - 1), y: (Math.floor(i / n) * height) / (n - 1) }));
