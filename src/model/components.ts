// Reusable components: a main group (or frame) and linked copies on the same page. Copies follow the
// main one, except for appearance and wording changed on the copy itself.
import * as cmd from '../store/commands';
import { createObj, uid } from './factory';
import { descendants, selectionBounds, topLevel, withDescendants } from './tree';
import type { Doc, Obj, Page, Point } from './types';

/** Properties a linked copy may change without being overwritten. */
export const OVERRIDABLE = ['fill', 'stroke', 'text', 'opacity', 'visible', 'gradient'] as const;

export const isInstanceRoot = (o: Obj | undefined) => !!o?.instanceOf;

export function createComponent(page: Page, ids: string[]): { page: Page; id: string } | null {
  const sel = topLevel(page, ids);
  const first = page.objects[sel[0]];
  if (!first) return null;
  if (sel.length === 1 && (first.type === 'group' || first.type === 'frame')) {
    if (first.instanceOf) return null;
    const b = first.type === 'group' ? selectionBounds(page, sel)! : {};
    return { page: cmd.patch(page, sel, () => ({ ...b, component: true, name: first.component ? first.name : `${first.name} component` })), id: first.id };
  }
  let next = page, id: string | null;
  if (sel.length > 1) ({ page: next, id } = cmd.group(page, sel));
  else {
    const g = createObj('group', { ...selectionBounds(page, sel)!, parentId: first.parentId, children: [first.id] });
    const swap = (list: string[]) => list.map((i) => (i === first.id ? g.id : i));
    const objects = { ...page.objects, [g.id]: g, [first.id]: { ...first, parentId: g.id } };
    if (first.parentId) objects[first.parentId] = { ...objects[first.parentId], children: swap(objects[first.parentId].children ?? []) };
    next = { ...page, objects, order: first.parentId ? page.order : swap(page.order) };
    id = g.id;
  }
  if (!id) return null;
  const name = `Component ${Object.values(next.objects).filter((o) => o.component).length + 1}`;
  return { page: cmd.patch(next, [id], () => ({ component: true, name })), id };
}

/** `from` is the page holding the main component, when that is not the page being added to. */
export function instantiate(page: Page, masterId: string, at: Point, from: Page = page): { page: Page; id: string } | null {
  const master = from.objects[masterId];
  if (!master?.component) return null;
  const originals = withDescendants(from, [masterId]);
  const copy = cmd.cloneObjects(originals, [masterId], at.x - master.x, at.y - master.y);
  const objects = { ...page.objects };
  copy.objects.forEach((o, i) => { objects[o.id] = { ...o, sourceId: originals[i].id }; });
  const id = copy.roots[0];
  const { component: _c, ...root } = objects[id];
  objects[id] = { ...root, instanceOf: masterId, parentId: null };
  return { page: { ...page, objects, order: [...page.order, id] }, id };
}

export function detach(page: Page, id: string): Page {
  const objects = { ...page.objects };
  for (const o of withDescendants(page, [id])) {
    const { instanceOf: _i, sourceId: _s, overrides: _o, ...rest } = objects[o.id];
    objects[o.id] = rest;
  }
  return { ...page, objects };
}

/** Rebuilds one linked copy from its main component; returns the page unchanged if already in step. */
function syncOne(page: Page, rootId: string, from: Page = page): Page {
  const root = page.objects[rootId];
  const master = from.objects[root.instanceOf!];
  if (!master?.component) return page;
  const dx = root.x - master.x, dy = root.y - master.y;
  const current = new Map(descendants(page, rootId).map((o) => [o.sourceId, o]));
  const sources = descendants(from, master.id);
  const ids = new Map<string, string>([[master.id, rootId], ...sources.map((m): [string, string] => [m.id, current.get(m.id)?.id ?? uid()])]);

  const follow = (m: Obj, old: Obj | undefined): Obj => {
    const next: Obj = {
      ...m,
      id: ids.get(m.id)!,
      parentId: m.id === master.id ? root.parentId : ids.get(m.parentId!)!,
      sourceId: m.id,
      x: m.x + dx,
      y: m.y + dy,
    };
    if (m.children) next.children = m.children.map((c) => ids.get(c)!);
    if (m.conn) {
      const end = (e: typeof m.conn.a) => ({ ...e, x: e.x + dx, y: e.y + dy, ...(e.id && ids.has(e.id) ? { id: ids.get(e.id)! } : {}) });
      next.conn = { ...m.conn, a: end(m.conn.a), b: end(m.conn.b) };
    }
    if (old?.overrides?.length) {
      const bag = next as unknown as Record<string, unknown>;
      for (const key of old.overrides) bag[key] = old[key as keyof Obj];
      next.overrides = old.overrides;
      // Different wording may need a different size.
      if (old.overrides.includes('text')) Object.assign(next, { width: old.width, height: old.height });
    }
    return next;
  };

  const { component: _c, ...rootSource } = master;
  const wanted = [{ ...follow(rootSource as Obj, root), sourceId: master.id, instanceOf: master.id, name: root.name, locked: root.locked, rotation: root.rotation },
    ...sources.map((m) => follow(m, current.get(m.id)))];
  const same = (a: Obj | undefined, b: Obj) => {
    if (!a) return false;
    const keys = new Set([...Object.keys(a), ...Object.keys(b)]) as Set<keyof Obj>;
    return [...keys].every((k) => a[k] === b[k] || JSON.stringify(a[k]) === JSON.stringify(b[k]));
  };
  const changed = wanted.filter((o) => !same(page.objects[o.id], o));
  const keep = new Set(wanted.map((o) => o.id));
  const gone = [...current.values()].filter((o) => !keep.has(o.id));
  if (!changed.length && !gone.length) return page;
  const objects = { ...page.objects };
  for (const o of changed) objects[o.id] = o;
  for (const o of gone) delete objects[o.id];
  return { ...page, objects };
}

export const syncComponents = (page: Page): Page =>
  Object.values(page.objects).filter(isInstanceRoot).reduce((p, o) => (p.objects[o.id] ? syncOne(p, o.id) : p), page);

/** Brings copies whose main component lives on another page up to date. Unchanged pages are kept as they are. */
export function syncDoc(doc: Doc): Doc {
  let changed = false;
  const pages = doc.pages.map((page) => {
    const next = Object.values(page.objects).filter(isInstanceRoot).reduce((p, o) => {
      if (!p.objects[o.id] || p.objects[o.instanceOf!]) return p;
      const home = doc.pages.find((q) => q.objects[o.instanceOf!]);
      return home ? syncOne(p, o.id, home) : p;
    }, page);
    changed ||= next !== page;
    return next;
  });
  return changed ? { ...doc, pages } : doc;
}

/** Points a linked copy at another main component. Parts are matched by name so changes made on the copy stay. */
export function swapVariant(page: Page, rootId: string, masterId: string, from: Page = page): Page {
  const root = page.objects[rootId];
  const master = from.objects[masterId];
  if (!root?.instanceOf || !master?.component || root.instanceOf === masterId) return page;
  const sources = descendants(from, masterId);
  const unused = new Set(sources.map((o) => o.id));
  const objects = { ...page.objects };
  for (const part of descendants(page, rootId)) {
    const match = sources.find((s) => unused.has(s.id) && s.name === part.name && s.type === part.type);
    if (match) unused.delete(match.id);
    objects[part.id] = { ...part, sourceId: match?.id ?? part.id };
  }
  // The new design decides the position of its parts, measured from the copy's own corner.
  objects[rootId] = { ...root, instanceOf: masterId, sourceId: masterId };
  return syncOne({ ...page, objects }, rootId, from);
}
