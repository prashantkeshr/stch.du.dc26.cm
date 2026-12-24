// Partial eraser: rubs out the part of a freehand stroke under the pointer, leaving editable pieces.
import { uid } from './factory';
import { boxFromPoints, center, pressurePoints, rotate } from './geometry';
import type { Obj, Point } from './types';

/** The pieces left over, or null when the eraser did not touch the stroke. */
export function eraseStroke(o: Obj, at: Point, radius: number): Obj[] | null {
  if (o.type !== 'path') return null;
  const c = center(o);
  const pts = pressurePoints(o).map((p) => ({ ...rotate(p, c, o.rotation), p: p.p }));
  const dense = pts.slice(0, 1);
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i];
    const n = Math.min(400, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / Math.max(1, radius / 2)));
    for (let k = 1; k <= n; k++) dense.push({ x: a.x + ((b.x - a.x) * k) / n, y: a.y + ((b.y - a.y) * k) / n, p: a.p + ((b.p - a.p) * k) / n });
  }
  const runs: (typeof dense)[] = [[]];
  let hit = false;
  for (const p of dense) {
    if (Math.hypot(p.x - at.x, p.y - at.y) < radius) {
      hit = true;
      if (runs[runs.length - 1].length) runs.push([]);
    } else runs[runs.length - 1].push(p);
  }
  if (!hit) return null;
  return runs.filter((r) => r.length > 1).map((r) => {
    const box = boxFromPoints(r);
    return {
      ...o, ...box, id: uid(), rotation: 0,
      points: r.map((p) => [box.width ? (p.x - box.x) / box.width : 0, box.height ? (p.y - box.y) / box.height : 0, p.p]),
    };
  });
}
