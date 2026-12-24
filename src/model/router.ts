// Right-angled connector routing: a simple elbow when it is clear, otherwise A* over the grid formed
// by the edges of the shapes in the way.
import type { Box, Point } from './types';

interface End { p: Point; dir: Point }
const STUB = 20;
const MARGIN = 16;
const TURN = 60;

/** Removes repeated and collinear points. */
export function tidy(pts: Point[]): Point[] {
  const out: Point[] = [];
  for (const p of pts) {
    const b = out[out.length - 1];
    if (b && Math.abs(b.x - p.x) < 0.01 && Math.abs(b.y - p.y) < 0.01) continue;
    const a = out[out.length - 2];
    if (a && ((Math.abs(a.x - b.x) < 0.01 && Math.abs(b.x - p.x) < 0.01) || (Math.abs(a.y - b.y) < 0.01 && Math.abs(b.y - p.y) < 0.01))) out.pop();
    out.push(p);
  }
  return out;
}

/** Whether any axis-aligned segment passes through the inside of a box. */
export function crosses(pts: Point[], boxes: Box[]): boolean {
  return pts.slice(1).some((q, i) => {
    const p = pts[i];
    return boxes.some((b) =>
      Math.min(p.x, q.x) < b.x + b.width - 0.5 && Math.max(p.x, q.x) > b.x + 0.5 &&
      Math.min(p.y, q.y) < b.y + b.height - 0.5 && Math.max(p.y, q.y) > b.y + 0.5);
  });
}

function elbow(a: End, b: End, a1: Point, b1: Point): Point[] {
  const ah = Math.abs(a.dir.x) > Math.abs(a.dir.y), bh = Math.abs(b.dir.x) > Math.abs(b.dir.y);
  if (ah && bh) { const x = (a1.x + b1.x) / 2; return [{ x, y: a1.y }, { x, y: b1.y }]; }
  if (!ah && !bh) { const y = (a1.y + b1.y) / 2; return [{ x: a1.x, y }, { x: b1.x, y }]; }
  return [ah ? { x: b1.x, y: a1.y } : { x: a1.x, y: b1.y }];
}

function search(start: Point, goal: Point, boxes: Box[]): Point[] | null {
  const walls = boxes.map((b) => ({ x: b.x - MARGIN, y: b.y - MARGIN, width: b.width + MARGIN * 2, height: b.height + MARGIN * 2 }));
  const axis = (values: number[]) => [...new Set(values)].sort((p, q) => p - q);
  const xs = axis([start.x, goal.x, (start.x + goal.x) / 2, ...walls.flatMap((w) => [w.x, w.x + w.width])]);
  const ys = axis([start.y, goal.y, (start.y + goal.y) / 2, ...walls.flatMap((w) => [w.y, w.y + w.height])]);
  const W = xs.length, H = ys.length;
  const inside = (x: number, y: number) => walls.some((w) => x > w.x && x < w.x + w.width && y > w.y && y < w.y + w.height);
  const target = xs.indexOf(goal.x) + ys.indexOf(goal.y) * W;
  const STEPS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const cost = new Float64Array(W * H * 4).fill(Infinity), from = new Int32Array(W * H * 4).fill(-1);
  // A binary heap of [priority, state].
  const heap: [number, number][] = [];
  const push = (item: [number, number]) => {
    let i = heap.push(item) - 1;
    for (let up = (i - 1) >> 1; i && heap[up][0] > item[0]; up = (i - 1) >> 1) { heap[i] = heap[up]; i = up; }
    heap[i] = item;
  };
  const pop = () => {
    const top = heap[0], last = heap.pop()!;
    if (heap.length) {
      let i = 0;
      for (let c = 1; c < heap.length; c = i * 2 + 1) {
        if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++;
        if (heap[c][0] >= last[0]) break;
        heap[i] = heap[c];
        i = c;
      }
      heap[i] = last;
    }
    return top;
  };
  const first = (xs.indexOf(start.x) + ys.indexOf(start.y) * W) * 4;
  for (let d = 0; d < 4; d++) { cost[first + d] = 0; push([0, first + d]); }
  while (heap.length) {
    const [, state] = pop();
    const cell = state >> 2, dir = state & 3;
    if (cell === target) {
      const path: Point[] = [];
      for (let s = state; s >= 0; s = from[s]) path.unshift({ x: xs[(s >> 2) % W], y: ys[((s >> 2) / W) | 0] });
      return path;
    }
    const i = cell % W, j = (cell / W) | 0;
    STEPS.forEach(([dx, dy], d) => {
      const ni = i + dx, nj = j + dy;
      if (ni < 0 || nj < 0 || ni >= W || nj >= H || inside((xs[i] + xs[ni]) / 2, (ys[j] + ys[nj]) / 2)) return;
      const next = (ni + nj * W) * 4 + d;
      const g = cost[state] + Math.abs(xs[ni] - xs[i]) + Math.abs(ys[nj] - ys[j]) + (d === dir ? 0 : TURN);
      if (g >= cost[next]) return;
      cost[next] = g;
      from[next] = state;
      push([g + Math.abs(goal.x - xs[ni]) + Math.abs(goal.y - ys[nj]), next]);
    });
  }
  return null;
}

/** Right-angled path between two anchors, around `ends` (the joined shapes) and `others`. */
export function route(a: End, b: End, ends: Box[], others: Box[]): Point[] {
  const a1 = { x: a.p.x + a.dir.x * STUB, y: a.p.y + a.dir.y * STUB };
  const b1 = { x: b.p.x + b.dir.x * STUB, y: b.p.y + b.dir.y * STUB };
  const simple = tidy([a.p, a1, ...elbow(a, b, a1, b1), b1, b.p]);
  const boxes = [...ends, ...others];
  if (!crosses(simple, boxes)) return simple;
  const found = search(a1, b1, boxes);
  return found ? tidy([a.p, ...found, b.p]) : simple;
}
