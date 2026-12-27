// Holes rubbed or lassoed out of any object. The object itself is kept, so they can be put back.
import { uid } from './factory';
import { center, rotate } from './geometry';
import type { Cut, Obj, Page, Point } from './types';

export const MAX_CUTS = 200;
const size = (o: Obj) => ({ w: Math.max(1, o.width), h: Math.max(1, o.height) });
const local = (o: Obj, p: Point): [number, number] => {
  const q = rotate(p, center(o), -o.rotation), { w, h } = size(o);
  return [+((q.x - o.x) / w).toFixed(5), +((q.y - o.y) / h).toFixed(5)];
};

/** A cut's points on the object as it is now, before its turn. */
export function cutPath(o: Obj, cut: Cut): Point[] {
  const { w, h } = size(o);
  return cut.pts.map(([u, v]) => ({ x: o.x + u * w, y: o.y + v * h }));
}
export const cutRadius = (o: Obj, cut: Cut) => (cut.r ?? 0) * Math.sqrt(size(o).w * size(o).h);

/**
 * The object with one more cut, or null if it would not touch it. With a radius the points are a
 * rubbed stroke; without one they outline an area. `keep` removes everything outside the area.
 */
export function addCut(o: Obj, world: Point[], how: { radius?: number; keep?: boolean } = {}): Obj | null {
  if (!world.length || (!how.radius && world.length < 3) || (o.cuts?.length ?? 0) >= MAX_CUTS) return null;
  const pts = world.slice(0, 2000).map((p) => local(o, p));
  const { w, h } = size(o), pad = (how.radius ?? 0) + (o.stroke?.width ?? 0) / 2;
  const xs = pts.map((p) => p[0] * w), ys = pts.map((p) => p[1] * h);
  if (Math.min(...xs) - pad > w || Math.max(...xs) + pad < 0 || Math.min(...ys) - pad > h || Math.max(...ys) + pad < 0) return null;
  const cut: Cut = { pts, ...(how.radius ? { r: +(how.radius / Math.sqrt(w * h)).toFixed(5) } : {}), ...(how.keep ? { keep: true } : {}) };
  return { ...o, cuts: [...(o.cuts ?? []), cut] };
}

export const restore = (o: Obj): Obj => ({ ...o, cuts: undefined });

function inside(poly: Point[], p: Point) {
  let hit = false;
  poly.forEach((a, i) => {
    const b = poly[(i + 1) % poly.length];
    if ((a.y > p.y) !== (b.y > p.y) && p.x < a.x + ((p.y - a.y) / (b.y - a.y)) * (b.x - a.x)) hit = !hit;
  });
  return hit;
}
function near(line: Point[], p: Point, r: number) {
  return line.some((a, i) => {
    const b = line[i + 1] ?? a, dx = b.x - a.x, dy = b.y - a.y;
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
    return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy) <= r;
  });
}

/** Whether this place on the page has been removed from the object. */
export function isCutAway(o: Obj, p: Point): boolean {
  if (!o.cuts) return false;
  const q = rotate(p, center(o), -o.rotation);
  return o.cuts.some((c) => (c.r ? near(cutPath(o, c), q, cutRadius(o, c)) : inside(cutPath(o, c), q) !== !!c.keep));
}

export type CutMode = 'erase' | 'lift' | 'keep';
/** Objects that have paint of their own to remove. Groups are opened up; frames are never cut. */
export function cuttable(page: Page, ids: string[]): Obj[] {
  return ids.flatMap((id) => {
    const o = page.objects[id];
    if (!o || o.locked || !o.visible) return [];
    if (o.type === 'group' || o.type === 'frame') return cuttable(page, o.children ?? []);
    return o.type === 'connector' ? [] : [o];
  });
}

/** Cuts an outlined area out of objects: removed, moved into a piece of its own, or all that stays. */
export function cutArea(page: Page, ids: string[], area: Point[], mode: CutMode): { page: Page; made: string[] } {
  let next = page;
  const made: string[] = [];
  for (const o of cuttable(page, ids)) {
    const changed = addCut(o, area, { keep: mode === 'keep' });
    if (!changed) continue;
    const objects = { ...next.objects };
    if (mode === 'lift') {
      const piece = addCut(o, area, { keep: true })!;
      const id = uid();
      objects[id] = { ...piece, id, name: `${o.name} piece`, x: o.x + 24, y: o.y + 24 };
      made.push(id);
      const after = (list: string[]) => list.flatMap((x) => (x === o.id ? [x, id] : [x]));
      if (o.parentId) objects[o.parentId] = { ...objects[o.parentId], children: after(objects[o.parentId].children!) };
      else next = { ...next, order: after(next.order) };
    }
    objects[o.id] = changed;
    next = { ...next, objects };
  }
  return { page: next, made };
}
