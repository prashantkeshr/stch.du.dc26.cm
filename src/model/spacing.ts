// Equal-spacing guides: line a dragged box up with the gaps its neighbours already have.
import type { Box } from './types';

export interface Mark { x1: number; y1: number; x2: number; y2: number }

type Axis = 'x' | 'y';

function solve(box: Box, others: Box[], tol: number, axis: Axis): { delta: number; marks: Mark[] } {
  const cross: Axis = axis === 'x' ? 'y' : 'x';
  const size = axis === 'x' ? 'width' : 'height';
  const across = axis === 'x' ? 'height' : 'width';
  const end = (b: Box) => b[axis] + b[size];
  const row = others
    .filter((o) => o[cross] < box[cross] + box[across] && o[cross] + o[across] > box[cross])
    .sort((a, b) => a[axis] - b[axis])
    .slice(0, 60);
  const mid = box[cross] + box[across] / 2;
  const mark = (from: number, to: number): Mark =>
    axis === 'x' ? { x1: from, y1: mid, x2: to, y2: mid } : { x1: mid, y1: from, x2: mid, y2: to };

  let best = tol, delta = 0, marks: Mark[] = [];
  const offer = (target: number, make: (at: number) => Mark[]) => {
    const d = target - box[axis];
    if (Math.abs(d) < best) { best = Math.abs(d); delta = d; marks = make(target); }
  };
  for (let i = 0; i < row.length; i++) {
    const a = row[i];
    for (let k = i + 1; k < row.length; k++) {
      const b = row[k];
      const gap = b[axis] - end(a);
      if (gap <= 0) continue;
      // After b, or before a, with the same gap.
      offer(end(b) + gap, (at) => [mark(end(a), b[axis]), mark(end(b), at)]);
      offer(a[axis] - gap - box[size], (at) => [mark(at + box[size], a[axis]), mark(end(a), b[axis])]);
      // Centred between the two.
      if (gap > box[size]) offer(end(a) + (gap - box[size]) / 2, (at) => [mark(end(a), at), mark(at + box[size], b[axis])]);
    }
  }
  return { delta, marks };
}

export function spacingSnap(box: Box, others: Box[], tol: number): { dx: number; dy: number; marks: Mark[] } {
  const x = solve(box, others, tol, 'x'), y = solve(box, others, tol, 'y');
  return { dx: x.delta, dy: y.delta, marks: [...x.marks, ...y.marks] };
}
