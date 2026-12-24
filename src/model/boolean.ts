// Boolean operations on closed outlines. Paper.js does the curve geometry and is loaded on first use.
import type paperType from 'paper';
import * as cmd from '../store/commands';
import { createObj } from './factory';
import { fromWorld, outlinesOf, type WNode, type WPath } from './path';
import { topLevel } from './tree';
import type { Obj, Page, Point } from './types';

export type BooleanOp = 'unite' | 'subtract' | 'intersect' | 'exclude';
export const BOOLEAN_OPS: [BooleanOp, string][] = [['unite', 'Union'], ['subtract', 'Subtract'], ['intersect', 'Intersect'], ['exclude', 'Exclude']];

const usable = (o: Obj) => {
  if (!['rect', 'ellipse', 'polygon', 'star', 'vector'].includes(o.type) || o.shape || o.locked) return false;
  return o.type !== 'vector' || !!o.paths?.length && o.paths.every((p) => p.closed);
};

/** The operands, bottom first, or null if the selection cannot be combined. */
export function booleanOperands(page: Page, ids: string[]): Obj[] | null {
  const roots = new Set(topLevel(page, ids));
  const ordered: Obj[] = [];
  const walk = (list: string[]) => {
    for (const id of list) {
      const o = page.objects[id];
      if (!o) continue;
      if (roots.has(id)) ordered.push(o);
      else if (o.children) walk(o.children);
    }
  };
  walk(page.order);
  return ordered.length > 1 && ordered.every(usable) ? ordered : null;
}

export async function booleanOp(page: Page, ids: string[], op: BooleanOp): Promise<{ page: Page; id: string } | null> {
  const operands = booleanOperands(page, ids);
  if (!operands) return null;
  const mod = await import('paper/dist/paper-core');
  const paper = (mod.default ?? mod) as unknown as typeof paperType;
  const scope = new paper.PaperScope();
  scope.setup(new scope.Size(1, 1));
  const rel = (a: Point, b?: Point) => (b ? new scope.Point(b.x - a.x, b.y - a.y) : undefined);
  const shape = (o: Obj) => new scope.CompoundPath({
    insert: false,
    fillRule: 'evenodd',
    children: outlinesOf(o)!.map((p) => new scope.Path({
      insert: false,
      closed: true,
      segments: p.nodes.map((n) => new scope.Segment(new scope.Point(n.p.x, n.p.y), rel(n.p, n.in), rel(n.p, n.out))),
    })),
  });
  let result: paper.PathItem = shape(operands[0]);
  for (const o of operands.slice(1)) result = result[op](shape(o), { insert: false });
  const pieces = (result instanceof scope.CompoundPath ? result.children : [result]) as paper.Path[];
  const at = (p: paper.Point): Point => ({ x: +p.x.toFixed(3), y: +p.y.toFixed(3) });
  const paths: WPath[] = pieces.filter((p) => p.segments?.length > 1).map((p) => ({
    closed: true,
    nodes: p.segments.map((s): WNode => ({
      p: at(s.point),
      ...(s.handleIn.isZero() ? {} : { in: at(s.point.add(s.handleIn)) }),
      ...(s.handleOut.isZero() ? {} : { out: at(s.point.add(s.handleOut)) }),
    })),
  }));
  scope.project.remove();
  if (!paths.length) return null;
  const base = operands[0];
  const made = createObj('vector', {
    name: BOOLEAN_OPS.find(([k]) => k === op)![1], parentId: base.parentId, fill: base.fill, stroke: base.stroke,
    opacity: base.opacity, shadow: base.shadow, gradient: base.gradient, ...fromWorld(paths),
  });
  let next = cmd.addObj(page, made, base.parentId);
  next = cmd.remove(next, operands.map((o) => o.id));
  return { page: next, id: made.id };
}
