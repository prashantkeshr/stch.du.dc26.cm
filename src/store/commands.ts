// Pure page -> page functions. Every edit goes through one of these, so undo works everywhere.
import { center, rotate, union } from '../model/geometry';
import { createObj, uid } from '../model/factory';
import { boundsOf, childrenOf, selectionBounds, topLevel, withDescendants } from '../model/tree';
import { OVERRIDABLE } from '../model/components';
import type { Box, ConnEnd, Obj, Page, Point } from '../model/types';

export function patch(page: Page, ids: string[], fn: (o: Obj) => Partial<Obj>): Page {
  const objects = { ...page.objects };
  for (const id of ids) {
    const o = objects[id];
    if (!o) continue;
    let change = fn(o);
    // Choosing a colour by hand unlinks the object from its colour style.
    if (o.fillToken && 'fill' in change && !('fillToken' in change) && change.fill !== o.fill) change = { ...change, fillToken: undefined };
    // Appearance or wording changed on part of a linked copy stays that way.
    const own = o.sourceId ? OVERRIDABLE.filter((k) => k in change) : [];
    objects[id] = { ...o, ...change, ...(own.length ? { overrides: [...new Set([...(o.overrides ?? []), ...own])] } : {}) };
  }
  return { ...page, objects };
}

function setChildren(page: Page, parentId: string | null, ids: string[]): Page {
  return parentId === null ? { ...page, order: ids } : patch(page, [parentId], () => ({ children: ids }));
}

export function addObj(page: Page, o: Obj, parentId: string | null = o.parentId): Page {
  const next = { ...page, objects: { ...page.objects, [o.id]: { ...o, parentId } } };
  return setChildren(next, parentId, [...childrenOf(page, parentId), o.id]);
}

export function remove(page: Page, ids: string[]): Page {
  const gone = new Set(withDescendants(page, ids).map((o) => o.id));
  const objects: Record<string, Obj> = {};
  for (const [id, o] of Object.entries(page.objects)) {
    if (gone.has(id)) continue;
    objects[id] = o.children?.some((c) => gone.has(c)) ? { ...o, children: o.children.filter((c) => !gone.has(c)) } : o;
  }
  let next: Page = { ...page, objects, order: page.order.filter((i) => !gone.has(i)) };
  const empty = Object.values(next.objects).filter((o) => o.type === 'group' && !o.children?.length).map((o) => o.id);
  if (empty.length) next = remove(next, empty);
  return next;
}

/** A frame drawn around things takes them in; otherwise it would sit on top and hide them. */
export function adoptInside(page: Page, frameId: string): Page {
  const frame = page.objects[frameId];
  if (!frame || frame.type !== 'frame' || frame.parentId !== null) return page;
  const within = page.order.filter((id) => {
    const o = page.objects[id];
    if (id === frameId || o.type === 'frame' || o.locked) return false;
    const b = boundsOf(page, id);
    return b.x >= frame.x && b.y >= frame.y && b.x + b.width <= frame.x + frame.width && b.y + b.height <= frame.y + frame.height;
  });
  if (!within.length) return page;
  const next = patch(page, within, () => ({ parentId: frameId }));
  const order = next.order.filter((id) => !within.includes(id));
  return { ...patch(next, [frameId], (f) => ({ children: [...(f.children ?? []), ...within] })), order };
}

export function move(page: Page, ids: string[], dx: number, dy: number): Page {
  const moving = new Set(withDescendants(page, ids).map((o) => o.id));
  // What is painted inside something travels with it.
  for (const o of Object.values(page.objects)) if (o.clipTo && moving.has(o.clipTo)) moving.add(o.id);
  return patch(page, [...moving], (o) => shifted(o, dx, dy));
}

/** New position, including a connector's loose ends. */
function shifted(o: Obj, dx: number, dy: number): Partial<Obj> {
  const c = o.conn;
  return {
    x: o.x + dx, y: o.y + dy,
    ...(c ? { conn: { ...c, a: { ...c.a, x: c.a.x + dx, y: c.a.y + dy }, b: { ...c.b, x: c.b.x + dx, y: c.b.y + dy } } } : {}),
  };
}

/** Scales the selection from box `from` to box `to`. Single rotated objects are resized by the caller. */
export function scaleTo(page: Page, ids: string[], from: Box, to: Box): Page {
  const sx = from.width ? to.width / from.width : 1;
  const sy = from.height ? to.height / from.height : 1;
  return patch(page, withDescendants(page, ids).map((o) => o.id), (o) => {
    const width = o.width * Math.abs(sx);
    const height = o.height * Math.abs(sy);
    const c = center(o);
    const cx = to.x + (c.x - from.x) * sx;
    const cy = to.y + (c.y - from.y) * sy;
    const next: Partial<Obj> = { x: cx - width / 2, y: cy - height / 2, width, height };
    if (o.conn) {
      const map = (e: typeof o.conn.a) => ({ ...e, x: to.x + (e.x - from.x) * sx, y: to.y + (e.y - from.y) * sy });
      next.conn = { ...o.conn, a: map(o.conn.a), b: map(o.conn.b) };
    }
    if (o.text && sx !== 1 && sy !== 1) next.text = { ...o.text, size: Math.max(1, o.text.size * Math.abs(sy)) };
    return next;
  });
}

export function rotateBy(page: Page, ids: string[], deg: number, around: Point): Page {
  return patch(page, withDescendants(page, ids).map((o) => o.id), (o) => {
    const c = rotate(center(o), around, deg);
    return { x: c.x - o.width / 2, y: c.y - o.height / 2, rotation: (((o.rotation + deg) % 360) + 360) % 360 };
  });
}

/** Copies of the objects and their descendants with fresh ids, ready to insert. */
export function cloneObjects(objs: Obj[], roots: string[], dx = 0, dy = 0): { objects: Obj[]; roots: string[] } {
  const ids = new Map(objs.map((o) => [o.id, uid()]));
  const end = (e: ConnEnd): ConnEnd => {
    const { id, side, ...at } = e;
    // Copies attach to copies; an end whose shape was not copied is left loose.
    return { ...at, x: e.x + dx, y: e.y + dy, ...(id && ids.has(id) ? { id: ids.get(id)!, side } : {}) };
  };
  return {
    objects: objs.map((o) => ({
      ...o,
      ...(o.conn ? { conn: { ...o.conn, a: end(o.conn.a), b: end(o.conn.b) } } : {}),
      ...(o.clipTo ? { clipTo: ids.get(o.clipTo) ?? o.clipTo } : {}),
      id: ids.get(o.id)!,
      parentId: o.parentId && ids.has(o.parentId) ? ids.get(o.parentId)! : null,
      children: o.children?.filter((c) => ids.has(c)).map((c) => ids.get(c)!),
      x: o.x + dx,
      y: o.y + dy,
    })),
    roots: roots.filter((r) => ids.has(r)).map((r) => ids.get(r)!),
  };
}

export function insert(page: Page, objects: Obj[], roots: string[]): Page {
  const map = { ...page.objects };
  for (const o of objects) map[o.id] = o;
  return { ...page, objects: map, order: [...page.order, ...roots] };
}

export function duplicate(page: Page, ids: string[], offset = 16): { page: Page; ids: string[] } {
  const roots = topLevel(page, ids);
  // Clone everything in one pass so connectors can be rebound between the copies.
  const c = cloneObjects(withDescendants(page, roots), roots, offset, offset);
  const map = { ...page.objects };
  for (const o of c.objects) map[o.id] = o;
  let next: Page = { ...page, objects: map };
  c.roots.forEach((id, i) => {
    const parentId = page.objects[roots[i]].parentId;
    next = patch(next, [id], () => ({ parentId }));
    next = setChildren(next, parentId, [...childrenOf(next, parentId), id]);
  });
  return { page: next, ids: c.roots };
}

export function group(page: Page, ids: string[]): { page: Page; id: string | null } {
  const sel = topLevel(page, ids);
  if (sel.length < 2) return { page, id: null };
  const parentId = page.objects[sel[0]].parentId;
  if (sel.some((i) => page.objects[i].parentId !== parentId)) return { page, id: null };
  const siblings = childrenOf(page, parentId);
  const ordered = siblings.filter((i) => sel.includes(i));
  const b = selectionBounds(page, ordered)!;
  const g = createObj('group', { ...b, parentId, children: ordered });
  const list = siblings.filter((i) => !sel.includes(i));
  list.splice(siblings.indexOf(ordered[ordered.length - 1]) - ordered.length + 1, 0, g.id);
  let next: Page = { ...page, objects: { ...page.objects, [g.id]: g } };
  next = patch(next, ordered, () => ({ parentId: g.id }));
  return { page: setChildren(next, parentId, list), id: g.id };
}

export function ungroup(page: Page, ids: string[]): { page: Page; ids: string[] } {
  let next = page;
  const freed: string[] = [];
  for (const id of ids) {
    const g = next.objects[id];
    if (g?.type !== 'group') { freed.push(id); continue; }
    const kids = g.children ?? [];
    const list = [...childrenOf(next, g.parentId)];
    list.splice(list.indexOf(id), 1, ...kids);
    next = patch(next, kids, () => ({ parentId: g.parentId }));
    next = setChildren(next, g.parentId, list);
    const { [id]: _drop, ...rest } = next.objects;
    next = { ...next, objects: rest };
    freed.push(...kids);
  }
  return { page: next, ids: freed };
}

export type Order = 'front' | 'back' | 'forward' | 'backward';
export function reorder(page: Page, ids: string[], how: Order): Page {
  let next = page;
  const parents = new Set(topLevel(page, ids).map((i) => page.objects[i].parentId));
  for (const parentId of parents) {
    const list = [...childrenOf(next, parentId)];
    const sel = list.filter((i) => ids.includes(i));
    if (how === 'front' || how === 'back') {
      const rest = list.filter((i) => !ids.includes(i));
      next = setChildren(next, parentId, how === 'front' ? [...rest, ...sel] : [...sel, ...rest]);
      continue;
    }
    const step = how === 'forward' ? 1 : -1;
    for (const id of how === 'forward' ? [...sel].reverse() : sel) {
      const i = list.indexOf(id), j = i + step;
      if (j >= 0 && j < list.length && !ids.includes(list[j])) [list[i], list[j]] = [list[j], list[i]];
    }
    next = setChildren(next, parentId, list);
  }
  return next;
}

/** Moves `id` to sit at `index` within `parentId` (used by the layers panel). */
export function reparent(page: Page, id: string, parentId: string | null, index: number): Page {
  const o = page.objects[id];
  if (!o || id === parentId || (parentId && withDescendants(page, [id]).some((d) => d.id === parentId))) return page;
  const from = childrenOf(page, o.parentId);
  const at = from.indexOf(id);
  let next = setChildren(page, o.parentId, from.filter((i) => i !== id));
  const list = [...childrenOf(next, parentId)];
  list.splice(o.parentId === parentId && at < index ? index - 1 : index, 0, id);
  next = patch(next, [id], () => ({ parentId }));
  return setChildren(next, parentId, list);
}

export type Align = 'left' | 'centerX' | 'right' | 'top' | 'centerY' | 'bottom';
export function align(page: Page, ids: string[], how: Align): Page {
  const sel = topLevel(page, ids);
  if (!sel.length) return page;
  const parent = page.objects[sel[0]].parentId;
  // A single object inside a frame aligns to that frame.
  const ref = sel.length === 1 && parent && page.objects[parent]?.type === 'frame'
    ? boundsOf(page, parent) : union(sel.map((i) => boundsOf(page, i)));
  let next = page;
  for (const id of sel) {
    const b = boundsOf(page, id);
    const dx = how === 'left' ? ref.x - b.x : how === 'right' ? ref.x + ref.width - b.x - b.width
      : how === 'centerX' ? ref.x + ref.width / 2 - b.x - b.width / 2 : 0;
    const dy = how === 'top' ? ref.y - b.y : how === 'bottom' ? ref.y + ref.height - b.y - b.height
      : how === 'centerY' ? ref.y + ref.height / 2 - b.y - b.height / 2 : 0;
    next = move(next, [id], dx, dy);
  }
  return next;
}

export function distribute(page: Page, ids: string[], axis: 'x' | 'y'): Page {
  const sel = topLevel(page, ids);
  if (sel.length < 3) return page;
  const size = axis === 'x' ? 'width' : 'height';
  const boxes = sel.map((id) => ({ id, b: boundsOf(page, id) })).sort((a, b) => a.b[axis] - b.b[axis]);
  const first = boxes[0].b, last = boxes[boxes.length - 1].b;
  const gap = (last[axis] + last[size] - first[axis] - boxes.reduce((s, x) => s + x.b[size], 0)) / (boxes.length - 1);
  let at = first[axis];
  let next = page;
  for (const { id, b } of boxes) {
    const d = at - b[axis];
    next = move(next, [id], axis === 'x' ? d : 0, axis === 'y' ? d : 0);
    at += b[size] + gap;
  }
  return next;
}
