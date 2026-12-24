// Connector geometry. A connector stores what its ends are attached to; its points are derived from
// that on every edit, so renderers, exporters and hit tests see an ordinary polyline.
import { boxFromPoints, center, objBounds, rotate } from './geometry';
import type { Box, ConnEnd, Head, Obj, Page, Point, Side } from './types';
import { route } from './router';
import { SHAPE_DEFS } from './shapes';

export const HEADS: [Head, string][] = [
  ['none', 'None'], ['arrow', 'Arrow'], ['triangle', 'Triangle'], ['triangle-filled', 'Solid triangle'],
  ['diamond', 'Diamond'], ['diamond-filled', 'Solid diamond'], ['circle', 'Circle'], ['one', 'One'], ['many', 'Many'],
];
const BINDABLE = new Set(['rect', 'ellipse', 'polygon', 'star', 'image', 'text', 'vector']);
export const bindable = (o: Obj) => BINDABLE.has(o.type);

export const SIDES: Exclude<Side, 'auto'>[] = ['t', 'r', 'b', 'l'];
const NORMAL = { t: { x: 0, y: -1 }, r: { x: 1, y: 0 }, b: { x: 0, y: 1 }, l: { x: -1, y: 0 } };

export interface Anchor { p: Point; dir: Point }
export function anchor(o: Obj, side: Exclude<Side, 'auto'>): Anchor {
  const c = center(o), n = NORMAL[side];
  // Icon shapes write their name underneath, so the bottom anchor sits below the text.
  const label = side === 'b' && o.shape && SHAPE_DEFS[o.shape]?.label === 'below' && o.text?.content
    ? o.text.content.split('\n').length * o.text.size * o.text.lineHeight + 6 : 0;
  const p = rotate({ x: c.x + (n.x * o.width) / 2, y: c.y + (n.y * o.height) / 2 + label }, c, o.rotation);
  return { p, dir: rotate(n, { x: 0, y: 0 }, o.rotation) };
}

export function connectorEnds(o: Obj): [Point, Point] {
  const p = o.points ?? [[0, 0], [1, 1]];
  const at = ([u, v]: number[]) => ({ x: o.x + u * o.width, y: o.y + v * o.height });
  return [at(p[0]), at(p[p.length - 1])];
}

function solve(page: Page, o: Obj): { a: Anchor; b: Anchor; boxes: Box[] } {
  const c = o.conn!;
  const options = (end: ConnEnd): Anchor[] => {
    const t = end.id ? page.objects[end.id] : undefined;
    if (!t) return [{ p: { x: end.x, y: end.y }, dir: { x: 0, y: 0 } }];
    return (end.side && end.side !== 'auto' ? [end.side] : SIDES).map((s) => anchor(t, s));
  };
  let a = options(c.a)[0], b = options(c.b)[0], best = Infinity;
  for (const x of options(c.a))
    for (const y of options(c.b)) {
      const d = Math.hypot(x.p.x - y.p.x, x.p.y - y.p.y);
      if (d < best - 0.01) { best = d; a = x; b = y; }
    }
  // A loose end leaves along whichever axis separates it most from the other end.
  const face = (from: Anchor, to: Anchor): Anchor => {
    if (from.dir.x || from.dir.y) return from;
    const dx = to.p.x - from.p.x, dy = to.p.y - from.p.y;
    return { p: from.p, dir: Math.abs(dx) >= Math.abs(dy) ? { x: Math.sign(dx) || 1, y: 0 } : { x: 0, y: Math.sign(dy) || 1 } };
  };
  const boxes = [c.a.id, c.b.id].flatMap((id) => (id && page.objects[id] ? [objBounds(page.objects[id])] : []));
  return { a: face(a, b), b: face(b, a), boxes };
}

/** Other shapes an elbow connector should go around. */
function obstacles(page: Page, o: Obj, area: Box): Box[] {
  const skip = new Set([o.id, o.conn!.a.id, o.conn!.b.id]);
  const out: Box[] = [];
  for (const other of Object.values(page.objects)) {
    if (skip.has(other.id) || !other.visible || !bindable(other) || other.type === 'text') continue;
    const b = objBounds(other);
    if (b.x < area.x + area.width && b.x + b.width > area.x && b.y < area.y + area.height && b.y + b.height > area.y) out.push(b);
    if (out.length >= 40) break;
  }
  return out;
}

/** Where a hand-placed bend sits: stored relative to the midpoint of the ends, so it travels with them. */
export const bendPoint = (a: Point, b: Point, via: { dx: number; dy: number }): Point =>
  ({ x: (a.x + b.x) / 2 + via.dx, y: (a.y + b.y) / 2 + via.dy });

function throughBend(route: 'straight' | 'elbow' | 'curved', a: Anchor, b: Anchor, via: Point): Point[] {
  if (route === 'straight') return [a.p, via, b.p];
  if (route === 'elbow') {
    // One corner on each side, turning the way each end leaves its shape.
    const corner = (end: Anchor) => (end.dir.x ? { x: via.x, y: end.p.y } : { x: end.p.x, y: via.y });
    return [a.p, corner(a), via, corner(b), b.p];
  }
  // A quadratic curve whose middle is the bend.
  const c = { x: 2 * via.x - (a.p.x + b.p.x) / 2, y: 2 * via.y - (a.p.y + b.p.y) / 2 };
  return Array.from({ length: 33 }, (_, i) => {
    const t = i / 32, u = 1 - t;
    return { x: u * u * a.p.x + 2 * u * t * c.x + t * t * b.p.x, y: u * u * a.p.y + 2 * u * t * c.y + t * t * b.p.y };
  });
}

function pathFor(page: Page, o: Obj, a: Anchor, b: Anchor, ends: Box[]): Point[] {
  if (o.conn!.via) return throughBend(o.conn!.route, a, b, bendPoint(a.p, b.p, o.conn!.via));
  if (o.conn!.route === 'straight') return [a.p, b.p];
  if (o.conn!.route === 'curved') {
    const k = Math.max(30, Math.hypot(b.p.x - a.p.x, b.p.y - a.p.y) * 0.4);
    const c1 = { x: a.p.x + a.dir.x * k, y: a.p.y + a.dir.y * k }, c2 = { x: b.p.x + b.dir.x * k, y: b.p.y + b.dir.y * k };
    return Array.from({ length: 33 }, (_, i) => {
      const t = i / 32, u = 1 - t;
      const mix = (p: number, q: number, r: number, s: number) => u * u * u * p + 3 * u * u * t * q + 3 * u * t * t * r + t * t * t * s;
      return { x: mix(a.p.x, c1.x, c2.x, b.p.x), y: mix(a.p.y, c1.y, c2.y, b.p.y) };
    });
  }
  const span = boxFromPoints([a.p, b.p]);
  const area = { x: span.x - 120, y: span.y - 120, width: span.width + 240, height: span.height + 240 };
  return route(a, b, ends, obstacles(page, o, area));
}

const close = (p: number, q: number) => Math.abs(p - q) < 0.005;

export function reroute(page: Page): Page {
  let objects: Page['objects'] | null = null;
  for (const o of Object.values(page.objects)) {
    if (!o.conn) continue;
    const view = objects ? { ...page, objects } : page;
    const { a, b, boxes } = solve(view, o);
    const pts = pathFor(view, o, a, b, boxes);
    const box = boxFromPoints(pts);
    const points = pts.map((p) => [box.width ? (p.x - box.x) / box.width : 0, box.height ? (p.y - box.y) / box.height : 0]);
    const end = (e: ConnEnd, q: Anchor): ConnEnd => ({ x: q.p.x, y: q.p.y, ...(e.id && page.objects[e.id] ? { id: e.id, side: e.side ?? 'auto' } : {}) });
    const next: Obj = { ...o, ...box, rotation: 0, points, conn: { ...o.conn, a: end(o.conn.a, a), b: end(o.conn.b, b) } };
    const same = o.points?.length === points.length && close(o.x, next.x) && close(o.y, next.y) && close(o.width, next.width) &&
      close(o.height, next.height) && o.conn.a.id === next.conn!.a.id && o.conn.b.id === next.conn!.b.id &&
      o.points.every((p, i) => close(p[0], points[i][0]) && close(p[1], points[i][1]));
    if (same) continue;
    objects ??= { ...page.objects };
    objects[o.id] = next;
  }
  return objects ? { ...page, objects } : page;
}

/** Path data for an end decoration. `paint` says how to fill it. */
export function headShape(tip: Point, from: Point, kind: Head, width: number): { d: string; paint: 'none' | 'ink' | 'paper' } | null {
  if (kind === 'none') return null;
  const ang = Math.atan2(tip.y - from.y, tip.x - from.x);
  const s = 9 + width * 2;
  /** point `back` behind the tip and `side` off the line */
  const P = (back: number, side: number) =>
    `${(tip.x - Math.cos(ang) * back - Math.sin(ang) * side).toFixed(2)} ${(tip.y - Math.sin(ang) * back + Math.cos(ang) * side).toFixed(2)}`;
  switch (kind) {
    case 'arrow': return { d: `M${P(s, s * 0.55)}L${P(0, 0)}L${P(s, -s * 0.55)}`, paint: 'none' };
    case 'triangle': return { d: `M${P(0, 0)}L${P(s, s * 0.6)}L${P(s, -s * 0.6)}Z`, paint: 'paper' };
    case 'triangle-filled': return { d: `M${P(0, 0)}L${P(s, s * 0.55)}L${P(s, -s * 0.55)}Z`, paint: 'ink' };
    case 'diamond': return { d: `M${P(0, 0)}L${P(s * 0.8, s * 0.45)}L${P(s * 1.6, 0)}L${P(s * 0.8, -s * 0.45)}Z`, paint: 'paper' };
    case 'diamond-filled': return { d: `M${P(0, 0)}L${P(s * 0.8, s * 0.45)}L${P(s * 1.6, 0)}L${P(s * 0.8, -s * 0.45)}Z`, paint: 'ink' };
    case 'circle': {
      const r = s * 0.35;
      return { d: `M${P(0, 0)}A${r} ${r} 0 1 0 ${P(r * 2, 0)}A${r} ${r} 0 1 0 ${P(0, 0)}Z`, paint: 'paper' };
    }
    case 'one': return { d: `M${P(s * 0.7, s * 0.55)}L${P(s * 0.7, -s * 0.55)}`, paint: 'none' };
    case 'many': return { d: `M${P(0, s * 0.55)}L${P(s, 0)}L${P(0, -s * 0.55)}`, paint: 'none' };
  }
}

/** SVG path data for the connector line; elbows get small rounded corners. */
export function connectorPath(o: Obj): string {
  const p = (o.points ?? []).map(([u, v]) => ({ x: o.x + u * o.width, y: o.y + v * o.height }));
  if (p.length < 2) return '';
  const n = (v: number) => +v.toFixed(2);
  let d = `M${n(p[0].x)} ${n(p[0].y)}`;
  for (let i = 1; i < p.length - 1; i++) {
    if (o.conn?.route !== 'elbow') { d += `L${n(p[i].x)} ${n(p[i].y)}`; continue; }
    const [a, b, c] = [p[i - 1], p[i], p[i + 1]];
    const l1 = Math.hypot(b.x - a.x, b.y - a.y), l2 = Math.hypot(c.x - b.x, c.y - b.y);
    const r = Math.min(8, l1 / 2, l2 / 2);
    if (!r) continue;
    d += `L${n(b.x + ((a.x - b.x) / l1) * r)} ${n(b.y + ((a.y - b.y) / l1) * r)}Q${n(b.x)} ${n(b.y)} ${n(b.x + ((c.x - b.x) / l2) * r)} ${n(b.y + ((c.y - b.y) / l2) * r)}`;
  }
  const last = p[p.length - 1];
  return `${d}L${n(last.x)} ${n(last.y)}`;
}

/** Halfway along the line, where a connector's label sits. */
export function midpoint(o: Obj): Point {
  const p = (o.points ?? []).map(([u, v]) => ({ x: o.x + u * o.width, y: o.y + v * o.height }));
  const seg = p.slice(1).map((q, i) => Math.hypot(q.x - p[i].x, q.y - p[i].y));
  let left = seg.reduce((s, v) => s + v, 0) / 2;
  for (let i = 0; i < seg.length; i++) {
    if (left <= seg[i] && seg[i] > 0) {
      const t = left / seg[i];
      return { x: p[i].x + (p[i + 1].x - p[i].x) * t, y: p[i].y + (p[i + 1].y - p[i].y) * t };
    }
    left -= seg[i];
  }
  return p[0] ?? { x: o.x, y: o.y };
}
