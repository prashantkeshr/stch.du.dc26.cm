import { hitObj, objBounds, union } from './geometry';
import type { Box, Obj, Page, Point } from './types';

export const childrenOf = (page: Page, id: string | null): string[] =>
  id === null ? page.order : page.objects[id]?.children ?? [];

export function descendants(page: Page, id: string): Obj[] {
  const out: Obj[] = [];
  for (const c of page.objects[id]?.children ?? []) {
    const o = page.objects[c];
    if (o) out.push(o, ...descendants(page, c));
  }
  return out;
}

/** The given ids plus everything inside them, without duplicates. */
export function withDescendants(page: Page, ids: string[]): Obj[] {
  const seen = new Map<string, Obj>();
  for (const id of ids) {
    const o = page.objects[id];
    if (!o) continue;
    seen.set(id, o);
    for (const d of descendants(page, id)) seen.set(d.id, d);
  }
  return [...seen.values()];
}

export function ancestors(page: Page, id: string): Obj[] {
  const out: Obj[] = [];
  let p = page.objects[id]?.parentId;
  while (p && page.objects[p]) {
    out.push(page.objects[p]);
    p = page.objects[p].parentId;
  }
  return out;
}

/** Drops ids whose ancestor is also selected. */
export const topLevel = (page: Page, ids: string[]) =>
  ids.filter((id) => page.objects[id] && !ancestors(page, id).some((a) => ids.includes(a.id)));

/** World bounds of an object; groups are the union of their children. */
export function boundsOf(page: Page, id: string): Box {
  const o = page.objects[id];
  if (o.type !== 'group') return objBounds(o);
  const kids = (o.children ?? []).filter((c) => page.objects[c]);
  return kids.length ? union(kids.map((c) => boundsOf(page, c))) : objBounds(o);
}

export const selectionBounds = (page: Page, ids: string[]): Box | null => {
  const boxes = ids.filter((i) => page.objects[i]).map((i) => boundsOf(page, i));
  return boxes.length ? union(boxes) : null;
};

export const pageBounds = (page: Page): Box | null =>
  selectionBounds(page, page.order.filter((i) => page.objects[i]?.visible));

/**
 * Topmost object under p. Groups are returned whole unless `entered` is that group;
 * frames pass the hit through to their children.
 */
export function hitTest(page: Page, p: Point, tol: number, entered: string | null = null): string | null {
  const walk = (ids: string[]): string | null => {
    for (let i = ids.length - 1; i >= 0; i--) {
      const o = page.objects[ids[i]];
      if (!o || !o.visible || o.locked) continue;
      if (o.type === 'group') {
        const inner = walk(o.children ?? []);
        if (inner) return o.id === entered || (entered && ancestors(page, entered).some((a) => a.id === o.id)) ? inner : o.id;
      } else if (o.type === 'frame') {
        if (!hitObj(o, p, tol)) continue;
        return walk(o.children ?? []) ?? o.id;
      } else if (hitObj(o, p, tol)) return o.id;
    }
    return null;
  };
  return walk(page.order);
}
