// Mind maps are ordinary shapes marked meta.mind, joined by curved connectors from parent to child.
import * as cmd from '../store/commands';
import { createObj, textStyle } from './factory';
import type { Obj, Page } from './types';

const GAP_X = 64;
const GAP_Y = 18;

export const isMind = (o: Obj | undefined): boolean => !!o?.meta?.mind;

const links = (page: Page) => Object.values(page.objects).filter((o) => o.conn?.a.id && o.conn.b.id && isMind(page.objects[o.conn.a.id]) && isMind(page.objects[o.conn.b.id]));
export const mindChildren = (page: Page, id: string) => links(page).filter((l) => l.conn!.a.id === id).map((l) => l.conn!.b.id!);
const parentOf = (page: Page, id: string) => links(page).find((l) => l.conn!.b.id === id)?.conn!.a.id;

export function mindRoot(page: Page, id: string): string {
  const seen = new Set<string>();
  let at = id;
  for (let up = parentOf(page, at); up && !seen.has(up); up = parentOf(page, at)) { seen.add(at); at = up; }
  return at;
}

export const mindTopic = (x: number, y: number, content = 'New topic', over: Partial<Obj> = {}) =>
  createObj('rect', {
    name: 'Topic', x, y, width: 150, height: 44, radius: 22, fill: '#eef1fd', meta: { mind: true },
    text: textStyle({ content, size: 14, align: 'center' }), ...over,
  });

export const mindLink = (a: string, b: string) =>
  createObj('connector', {
    name: 'Branch', stroke: { color: '#8a8f9e', width: 2, dash: 'solid' },
    conn: { a: { id: a, side: 'auto', x: 0, y: 0 }, b: { id: b, side: 'auto', x: 0, y: 0 }, route: 'curved', startHead: 'none', endHead: 'none' },
  });

export function addMindNode(page: Page, from: string, as: 'child' | 'sibling'): { page: Page; id: string } {
  const parent = (as === 'sibling' && parentOf(page, from)) || from;
  const p = page.objects[parent];
  const node = mindTopic(p.x + p.width + GAP_X, p.y, 'New topic', { parentId: p.parentId });
  return { page: cmd.addObj(cmd.addObj(page, node, p.parentId), mindLink(parent, node.id), p.parentId), id: node.id };
}

/** Balances the root's branches to its right and left and stacks every subtree without overlap. */
export function layoutMind(page: Page, rootId: string): Page {
  const root = page.objects[rootId];
  if (!root) return page;
  const seen = new Set([rootId]);
  const tree = new Map<string, string[]>();
  const gather = (id: string) => {
    const kids = mindChildren(page, id).filter((k) => !seen.has(k));
    for (const k of kids) seen.add(k);
    tree.set(id, kids);
    kids.forEach(gather);
  };
  gather(rootId);
  const height = (id: string): number => Math.max(page.objects[id].height, tree.get(id)!.reduce((s, k) => s + height(k) + GAP_Y, -GAP_Y));

  const sides: [string[], string[]] = [[], []];
  const totals = [0, 0];
  for (const k of tree.get(rootId)!) {
    const side = totals[1] < totals[0] ? 1 : 0;
    sides[side].push(k);
    totals[side] += height(k) + GAP_Y;
  }

  let next = page;
  const facing = new Map<string, 'r' | 'l'>();
  const place = (ids: string[], edge: number, mid: number, dir: 1 | -1) => {
    let top = mid - ids.reduce((s, k) => s + height(k) + GAP_Y, -GAP_Y) / 2;
    for (const id of ids) {
      const o = page.objects[id], h = height(id);
      const x = dir > 0 ? edge + GAP_X : edge - GAP_X - o.width;
      next = cmd.move(next, [id], x - o.x, top + h / 2 - o.height / 2 - o.y);
      facing.set(id, dir > 0 ? 'r' : 'l');
      place(tree.get(id)!, dir > 0 ? x + o.width : x, top + h / 2, dir);
      top += h + GAP_Y;
    }
  };
  const mid = root.y + root.height / 2;
  place(sides[0], root.x + root.width, mid, 1);
  place(sides[1], root.x, mid, -1);

  const branches = links(next).filter((l) => facing.has(l.conn!.b.id!));
  return cmd.patch(next, branches.map((l) => l.id), (l) => {
    const out = facing.get(l.conn!.b.id!)!;
    return { conn: { ...l.conn!, a: { ...l.conn!.a, side: out }, b: { ...l.conn!.b, side: out === 'r' ? 'l' : 'r' } } };
  });
}
