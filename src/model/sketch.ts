// Sketching aids: paint that stays inside a shape, seamless tiles and perspective.
import { uid } from './factory';
import type { Obj, Page, Point } from './types';

/** The object another is painted inside, if it is still there to be seen. */
export function clipBase(page: Page, o: Obj): Obj | null {
  const base = o.clipTo ? page.objects[o.clipTo] : undefined;
  return base && base.visible && base.id !== o.id ? base : null;
}

/** Clips an object to the one under it (or to what that one is clipped to); asked again, frees it. */
export function clipToBelow(page: Page, id: string): Page {
  const o = page.objects[id];
  if (!o) return page;
  const list = o.parentId ? page.objects[o.parentId].children! : page.order;
  const below = page.objects[list[list.indexOf(id) - 1]];
  const clipTo = o.clipTo ? undefined : below && (below.clipTo ?? below.id);
  if (!o.clipTo && !clipTo) return page;
  return { ...page, objects: { ...page.objects, [id]: { ...o, clipTo } } };
}

/** Copies of a stroke shifted by whole tiles, for the parts that run over an edge of the tile. */
export function wrapCopies(o: Obj, tile: Obj): Obj[] {
  const pad = (o.stroke?.width ?? 0) / 2;
  const made: Obj[] = [];
  for (const dx of [-1, 0, 1]) for (const dy of [-1, 0, 1]) {
    if (!dx && !dy) continue;
    const x = o.x + dx * tile.width, y = o.y + dy * tile.height;
    if (x - pad < tile.x + tile.width && x + o.width + pad > tile.x && y - pad < tile.y + tile.height && y + o.height + pad > tile.y)
      made.push({ ...o, id: uid(), x, y });
  }
  return made;
}

/**
 * The point a straight stroke from `start` should end at: along whichever perspective direction is
 * closest to where the pointer is. One point also allows level and upright lines; two allow upright.
 */
export function snapPerspective(start: Point, to: Point, vps: Point[]): Point {
  const dirs = vps.map((v) => ({ x: v.x - start.x, y: v.y - start.y }));
  if (vps.length < 3) dirs.push({ x: 0, y: 1 });
  if (vps.length < 2) dirs.push({ x: 1, y: 0 });
  const d = { x: to.x - start.x, y: to.y - start.y };
  let best = to, miss = Infinity;
  for (const v of dirs) {
    const len = Math.hypot(v.x, v.y) || 1, ux = v.x / len, uy = v.y / len;
    const along = d.x * ux + d.y * uy, off = Math.abs(d.x * uy - d.y * ux);
    if (off < miss) { miss = off; best = { x: start.x + ux * along, y: start.y + uy * along }; }
  }
  return best;
}
