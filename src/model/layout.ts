// Layered ("flowchart") layout: rank nodes along the arrows, then order each rank to reduce crossings.
import * as cmd from '../store/commands';
import { selectionBounds } from './tree';
import type { Page } from './types';

const GAP_RANK = 80;
const GAP_NODE = 48;

export function layered(page: Page, ids: string[], direction: 'down' | 'right'): Page {
  const nodes = ids.filter((id) => page.objects[id] && !page.objects[id].conn);
  if (nodes.length < 2) return page;
  const set = new Set(nodes);
  const out = new Map(nodes.map((id) => [id, [] as string[]]));
  for (const { conn } of Object.values(page.objects)) {
    const a = conn?.a.id, b = conn?.b.id;
    if (a && b && a !== b && set.has(a) && set.has(b)) out.get(a)!.push(b);
  }
  // Depth-first order; edges that close a loop are left out so ranking terminates.
  const state = new Map<string, 1 | 2>(), order: string[] = [], forward: [string, string][] = [];
  const visit = (id: string) => {
    state.set(id, 1);
    for (const next of out.get(id)!) {
      if (state.get(next) === 1) continue;
      forward.push([id, next]);
      if (!state.has(next)) visit(next);
    }
    state.set(id, 2);
    order.unshift(id);
  };
  const hasIncoming = new Set([...out.values()].flat());
  for (const id of [...nodes.filter((i) => !hasIncoming.has(i)), ...nodes]) if (!state.has(id)) visit(id);

  const rank = new Map(nodes.map((id) => [id, 0]));
  for (const id of order) for (const [a, b] of forward) if (a === id) rank.set(b, Math.max(rank.get(b)!, rank.get(a)! + 1));
  const ranks: string[][] = [];
  for (const id of nodes) (ranks[rank.get(id)!] ??= []).push(id);
  // Order each rank by the average position of what points into it.
  for (let r = 1; r < ranks.length; r++) {
    const weight = (id: string) => {
      const from = forward.filter(([, b]) => b === id).map(([a]) => ranks[rank.get(a)!].indexOf(a));
      return from.length ? from.reduce((s, v) => s + v, 0) / from.length : 0;
    };
    ranks[r].sort((a, b) => weight(a) - weight(b));
  }

  const origin = selectionBounds(page, nodes)!;
  const down = direction === 'down';
  const main = (id: string) => (down ? page.objects[id].height : page.objects[id].width);
  const cross = (id: string) => (down ? page.objects[id].width : page.objects[id].height);
  const span = (list: string[]) => list.reduce((s, id) => s + cross(id) + GAP_NODE, -GAP_NODE);
  const widest = Math.max(...ranks.map(span));
  let next = page, at = down ? origin.y : origin.x;
  for (const list of ranks) {
    let c = (down ? origin.x : origin.y) + (widest - span(list)) / 2;
    for (const id of list) {
      const o = page.objects[id];
      next = cmd.move(next, [id], (down ? c : at) - o.x, (down ? at : c) - o.y);
      c += cross(id) + GAP_NODE;
    }
    at += Math.max(...list.map(main)) + GAP_RANK;
  }
  // Arrows that follow the flow leave the far side of one rank and enter the near side of the next.
  const [out_, in_] = down ? (['b', 't'] as const) : (['r', 'l'] as const);
  const conns = Object.values(next.objects).filter((o) => o.conn?.a.id && o.conn.b.id && set.has(o.conn.a.id) && set.has(o.conn.b.id));
  return cmd.patch(next, conns.map((o) => o.id), (o) => {
    const flows = rank.get(o.conn!.b.id!)! > rank.get(o.conn!.a.id!)!;
    return { conn: { ...o.conn!, a: { ...o.conn!.a, side: flows ? out_ : 'auto' }, b: { ...o.conn!.b, side: flows ? in_ : 'auto' } } };
  });
}

/** Parent-to-children links among the chosen nodes, as a forest (each node gets at most one parent). */
function forest(page: Page, ids: string[]) {
  const nodes = ids.filter((id) => page.objects[id] && !page.objects[id].conn);
  const set = new Set(nodes);
  const links = Object.values(page.objects).flatMap(({ conn }) => (conn?.a.id && conn.b.id && set.has(conn.a.id) && set.has(conn.b.id) ? [[conn.a.id, conn.b.id]] : []));
  const kids = new Map(nodes.map((id) => [id, [] as string[]]));
  const seen = new Set<string>();
  const grow = (id: string) => {
    seen.add(id);
    for (const [a, b] of links) if (a === id && !seen.has(b)) { kids.get(id)!.push(b); grow(b); }
  };
  const pointed = new Set(links.map(([, b]) => b));
  const roots: string[] = [];
  for (const id of [...nodes.filter((i) => !pointed.has(i)), ...nodes]) if (!seen.has(id)) { roots.push(id); grow(id); }
  return { nodes, kids, roots };
}

const place = (page: Page, at: Map<string, { x: number; y: number }>) =>
  [...at].reduce((p, [id, q]) => cmd.move(p, [id], q.x - p.objects[id].x, q.y - p.objects[id].y), page);

/** Tidy tree: every parent sits over the middle of its own children. */
export function tree(page: Page, ids: string[], direction: 'down' | 'right'): Page {
  const { nodes, kids, roots } = forest(page, ids);
  if (nodes.length < 2) return page;
  const down = direction === 'down';
  const origin = selectionBounds(page, nodes)!;
  const main = (id: string) => (down ? page.objects[id].height : page.objects[id].width);
  const cross = (id: string) => (down ? page.objects[id].width : page.objects[id].height);
  const level = Math.max(...nodes.map(main)) + GAP_RANK;
  const at = new Map<string, { x: number; y: number }>();
  let edge = down ? origin.x : origin.y;
  /** Returns the node's centre across the flow. */
  const lay = (id: string, depth: number): number => {
    const children = kids.get(id)!;
    let mid: number;
    if (children.length) {
      const centres = children.map((c) => lay(c, depth + 1));
      mid = (centres[0] + centres[centres.length - 1]) / 2;
    } else {
      mid = edge + cross(id) / 2;
      edge += cross(id) + GAP_NODE;
    }
    const along = (down ? origin.y : origin.x) + depth * level;
    at.set(id, down ? { x: mid - cross(id) / 2, y: along } : { x: along, y: mid - cross(id) / 2 });
    return mid;
  };
  roots.forEach((r) => lay(r, 0));
  return place(page, at);
}

/** Children on rings around the first root, each branch given room in proportion to its leaves. */
export function radial(page: Page, ids: string[]): Page {
  const { nodes, kids, roots } = forest(page, ids);
  if (nodes.length < 2) return page;
  const [root, ...others] = roots;
  kids.get(root)!.push(...others);
  const leaves = (id: string): number => kids.get(id)!.reduce((s, c) => s + leaves(c), 0) || 1;
  const size = Math.max(...nodes.map((id) => Math.max(page.objects[id].width, page.objects[id].height)));
  const ring = Math.max(size + GAP_RANK, (leaves(root) * (size + GAP_NODE)) / (Math.PI * 2));
  const start = page.objects[root];
  const cx = start.x + start.width / 2, cy = start.y + start.height / 2;
  const at = new Map<string, { x: number; y: number }>();
  const lay = (id: string, depth: number, from: number, to: number) => {
    const o = page.objects[id], a = (from + to) / 2;
    at.set(id, { x: cx + Math.cos(a) * ring * depth - o.width / 2, y: cy + Math.sin(a) * ring * depth - o.height / 2 });
    let next = from;
    for (const c of kids.get(id)!) {
      const share = ((to - from) * leaves(c)) / leaves(id);
      lay(c, depth + 1, next, next + share);
      next += share;
    }
  };
  lay(root, 0, -Math.PI, Math.PI);
  return place(page, at);
}
