import type { Obj } from './types';

/** A line pulled from a ruler: `x` is upright at that x, `y` is level at that y. */
export interface RulerGuide { axis: 'x' | 'y'; at: number }

/** The left and right edge of every column of a frame's grid. */
export function columnEdges(o: Obj): number[] {
  if (!o.grid) return [];
  const { columns, gutter, margin } = o.grid;
  const width = (o.width - margin * 2 - gutter * (columns - 1)) / columns;
  if (width <= 0) return [];
  return Array.from({ length: columns }, (_, i) => o.x + margin + i * (width + gutter)).flatMap((left) => [left, left + width]);
}
