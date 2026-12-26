// The knife: cut drawn strokes and closed shapes along a straight line.
import * as cmd from '../store/commands';
import { booleanOp } from './boolean';
import { createObj, uid } from './factory';
import { boxFromPoints } from './geometry';
import type { Obj, Page, Point } from './types';

/** Where segment a–b crosses p–q, as a fraction of a–b, or null. */
function crossing(a: Point, b: Point, p: Point, q: Point): number | null {
  const d = (b.x - a.x) * (q.y - p.y) - (b.y - a.y) * (q.x - p.x);
  if (!d) return null;
  const t = ((p.x - a.x) * (q.y - p.y) - (p.y - a.y) * (q.x - p.x)) / d;
  const u = ((p.x - a.x) * (b.y - a.y) - (p.y - a.y) * (b.x - a.x)) / d;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? t : null;
}

/** The pieces of a stroke after the cut; empty when the line misses it. */
export function cutStroke(o: Obj, p: Point, q: Point): Obj[] {
  const world = (o.points ?? []).map(([u, v, pr]) => ({ x: o.x + u * o.width, y: o.y + v * o.height, pr: pr ?? 0.5 }));
  const runs = [world.slice(0, 1)];
  for (let i = 1; i < world.length; i++) {
    const a = world[i - 1], b = world[i], t = crossing(a, b, p, q);
    if (t !== null) {
      const at = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, pr: a.pr };
      runs[runs.length - 1].push(at);
      runs.push([at]);
    }
    runs[runs.length - 1].push(b);
  }
  if (runs.length < 2) return [];
  return runs.filter((r) => r.length > 1).map((r) => {
    const box = boxFromPoints(r);
    return { ...o, id: uid(), ...box, points: r.map((s) => [box.width ? (s.x - box.x) / box.width : 0, box.height ? (s.y - box.y) / box.height : 0, s.pr]) };
  });
}

/** Cuts everything the line passes through. Null when it touches nothing. */
export async function knife(page: Page, p: Point, q: Point): Promise<Page | null> {
  const length = Math.hypot(q.x - p.x, q.y - p.y);
  if (length < 2) return null;
  const ux = (q.x - p.x) / length, uy = (q.y - p.y) / length;
  let next = page, changed = false;
  for (const id of page.order) {
    const o = page.objects[id];
    if (o.locked || !o.visible || o.rotation && o.type === 'path') continue;
    if (o.type === 'path') {
      const pieces = cutStroke(o, p, q);
      if (!pieces.length) continue;
      const order = next.order.flatMap((i) => (i === id ? pieces.map((x) => x.id) : [i]));
      const objects = { ...next.objects, ...Object.fromEntries(pieces.map((x) => [x.id, x])) };
      delete objects[id];
      next = { ...next, objects, order };
      changed = true;
      continue;
    }
    if (!['rect', 'ellipse', 'polygon', 'star', 'vector'].includes(o.type)) continue;
    // The cut must enter and leave the shape's box.
    const corners = [{ x: o.x, y: o.y }, { x: o.x + o.width, y: o.y }, { x: o.x + o.width, y: o.y + o.height }, { x: o.x, y: o.y + o.height }];
    if (corners.filter((c, i) => crossing(p, q, c, corners[(i + 1) % 4]) !== null).length < 2) continue;
    const far = (Math.hypot(o.width, o.height) + length) * 3;
    const half = async (side: 1 | -1) => {
      const ring = [
        { x: p.x - ux * far, y: p.y - uy * far }, { x: q.x + ux * far, y: q.y + uy * far },
        { x: q.x + ux * far - uy * far * side, y: q.y + uy * far + ux * far * side }, { x: p.x - ux * far - uy * far * side, y: p.y - uy * far + ux * far * side },
      ];
      const box = boxFromPoints(ring);
      const blade = createObj('vector', { ...box, paths: [{ closed: true, nodes: ring.map((c) => ({ u: (c.x - box.x) / box.width, v: (c.y - box.y) / box.height })) }] });
      const copy = { ...o, id: uid(), parentId: null };
      const work = cmd.addObj(cmd.addObj({ ...page, objects: {}, order: [] }, copy), blade);
      const done = await booleanOp(work, [copy.id, blade.id], 'intersect');
      return done ? done.page.objects[done.id] : null;
    };
    const parts = [await half(1), await half(-1)].filter((x): x is Obj => !!x && x.width > 0.5 && x.height > 0.5).map((x) => ({ ...x, parentId: o.parentId }));
    if (parts.length < 2) continue;
    const order = next.order.flatMap((i) => (i === id ? parts.map((x) => x.id) : [i]));
    const objects = { ...next.objects, ...Object.fromEntries(parts.map((x) => [x.id, x])) };
    delete objects[id];
    next = { ...next, objects, order };
    changed = true;
  }
  return changed ? next : null;
}
