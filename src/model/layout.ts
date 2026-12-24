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
