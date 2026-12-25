import type { Point } from './types';

export type Symmetry = 'off' | 'x' | 'y' | 'both' | '6' | '8';
export const SYMMETRIES: [Symmetry, string][] = [['off', 'No mirror'], ['x', 'Mirror left and right'], ['y', 'Mirror top and bottom'], ['both', 'Four ways'], ['6', 'Six-way mandala'], ['8', 'Eight-way mandala']];

/** The extra copies of a stroke (not the stroke itself); each point is [x, y, pressure]. */
export function mirrors(points: number[][], mode: Symmetry, centre: Point): number[][][] {
  const map = (f: (x: number, y: number) => [number, number]) => points.map(([x, y, ...rest]) => {
    const [dx, dy] = f(x - centre.x, y - centre.y);
    return [centre.x + dx, centre.y + dy, ...rest];
  });
  const flipX = () => map((x, y) => [-x, y]), flipY = () => map((x, y) => [x, -y]);
  if (mode === 'x') return [flipX()];
  if (mode === 'y') return [flipY()];
  if (mode === 'both') return [flipX(), flipY(), map((x, y) => [-x, -y])];
  if (mode === 'off') return [];
  const n = Number(mode);
  return Array.from({ length: n - 1 }, (_, i) => {
    const a = (2 * Math.PI * (i + 1)) / n, cos = Math.cos(a), sin = Math.sin(a);
    return map((x, y) => [x * cos - y * sin, x * sin + y * cos]);
  });
}
