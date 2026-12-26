// Editing maths for vector outlines. Nodes are stored normalised to the object's box; tools work on
// them in world coordinates (rotation and flips already applied) and write the result back.
import { boxFromPoints, center, rotate, shapeVertices, simplify, pathPoints } from './geometry';
import type { Obj, PathNode, Point, SubPath } from './types';

export interface WNode { p: Point; in?: Point; out?: Point }
export interface WPath { nodes: WNode[]; closed: boolean }

const lerp = (a: Point, b: Point, t: number): Point => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
const curveAt = (a: Point, b: Point, c: Point, d: Point, t: number): Point => {
  const ab = lerp(a, b, t), bc = lerp(b, c, t), cd = lerp(c, d, t);
  return lerp(lerp(ab, bc, t), lerp(bc, cd, t), t);
};
const segments = (p: WPath) => (p.closed ? p.nodes.length : p.nodes.length - 1);

/** Points along every outline, for bounds and hit testing. */
export function flattenPaths(paths: WPath[], steps = 24): Point[][] {
  return paths.map((path) => {
    const out: Point[] = path.nodes.length ? [path.nodes[0].p] : [];
    for (let i = 0; i < segments(path); i++) {
      const a = path.nodes[i], b = path.nodes[(i + 1) % path.nodes.length];
      if (!a.out && !b.in) out.push(b.p);
      else for (let k = 1; k <= steps; k++) out.push(curveAt(a.p, a.out ?? a.p, b.in ?? b.p, b.p, k / steps));
    }
    return out;
  });
}

/** Geometry fields for a vector object holding these outlines. */
export function fromWorld(paths: WPath[]): { x: number; y: number; width: number; height: number; rotation: number; paths: SubPath[] } {
  const b = boxFromPoints(flattenPaths(paths).flat());
  // A perfectly straight path still needs a box it can be stored in.
  const width = b.width || 1, height = b.height || 1;
  const norm = (p: Point): [number, number] => [+((p.x - b.x) / width).toFixed(5), +((p.y - b.y) / height).toFixed(5)];
  return {
    x: b.x, y: b.y, width, height, rotation: 0,
    paths: paths.map((path) => ({
      closed: path.closed,
      nodes: path.nodes.map((n) => {
        const [u, v] = norm(n.p);
        const node: PathNode = { u, v };
        if (n.in) node.in = norm(n.in);
        if (n.out) node.out = norm(n.out);
        return node;
      }),
    })),
  };
}

export function worldPaths(o: Obj): WPath[] {
  const c = center(o);
  const world = (u: number, v: number) => rotate(
    { x: o.x + (o.flipX ? 1 - u : u) * o.width, y: o.y + (o.flipY ? 1 - v : v) * o.height }, c, o.rotation);
  return (o.paths ?? []).map((path) => ({
    closed: path.closed,
    nodes: path.nodes.map((n) => {
      const node: WNode = { p: world(n.u, n.v) };
      if (n.in) node.in = world(...n.in);
      if (n.out) node.out = world(...n.out);
      return node;
    }),
  }));
}

/** Splits segment `seg` at parameter t; the outline does not change. */
export function insertNode(paths: WPath[], path: number, seg: number, t: number): WPath[] {
  const target = paths[path];
  const nodes = target.nodes.map((n) => ({ ...n }));
  const a = nodes[seg], b = nodes[(seg + 1) % nodes.length];
  let added: WNode;
  if (!a.out && !b.in) added = { p: lerp(a.p, b.p, t) };
  else {
    const c1 = a.out ?? a.p, c2 = b.in ?? b.p;
    const ab = lerp(a.p, c1, t), bc = lerp(c1, c2, t), cd = lerp(c2, b.p, t);
    const abc = lerp(ab, bc, t), bcd = lerp(bc, cd, t);
    added = { p: lerp(abc, bcd, t), in: abc, out: bcd };
    a.out = ab;
    b.in = cd;
  }
  nodes.splice(seg + 1, 0, added);
  return paths.map((p, i) => (i === path ? { ...p, nodes } : p));
}

/** Removes a node; an outline left with fewer than two goes with it. */
export function deleteNode(paths: WPath[], path: number, index: number): WPath[] {
  return paths
    .map((p, i) => (i === path ? { ...p, nodes: p.nodes.filter((_, k) => k !== index) } : p))
    .filter((p) => p.nodes.length > 1);
}

export function toggleSmooth(paths: WPath[], path: number, index: number): WPath[] {
  const target = paths[path], count = target.nodes.length, node = target.nodes[index];
  let next: WNode = { p: node.p };
  if (!node.in && !node.out) {
    const prev = target.nodes[target.closed ? (index - 1 + count) % count : Math.max(0, index - 1)].p;
    const after = target.nodes[target.closed ? (index + 1) % count : Math.min(count - 1, index + 1)].p;
    const dx = (after.x - prev.x) / 6, dy = (after.y - prev.y) / 6;
    next = { p: node.p, in: { x: node.p.x - dx, y: node.p.y - dy }, out: { x: node.p.x + dx, y: node.p.y + dy } };
  }
  return paths.map((p, i) => (i === path ? { ...p, nodes: p.nodes.map((n, k) => (k === index ? next : n)) } : p));
}

/** Nearest place on any segment, for adding a node there. */
export function nearestSegment(paths: WPath[], q: Point): { path: number; seg: number; t: number; distance: number } | null {
  let best: { path: number; seg: number; t: number; distance: number } | null = null;
  paths.forEach((path, pi) => {
    for (let i = 0; i < segments(path); i++) {
      const a = path.nodes[i], b = path.nodes[(i + 1) % path.nodes.length];
      for (let k = 1; k < 40; k++) {
        const p = curveAt(a.p, a.out ?? a.p, b.in ?? b.p, b.p, k / 40);
        // Straight segments are parameterised linearly by insertNode.
        const at = !a.out && !b.in ? lerp(a.p, b.p, k / 40) : p;
        const distance = Math.hypot(at.x - q.x, at.y - q.y);
        if (!best || distance < best.distance) best = { path: pi, seg: i, t: k / 40, distance };
      }
    }
  });
  return best;
}

const K = 0.5523;
const corners = (pts: Point[]): WNode[] => pts.map((p) => ({ p }));

function outline(o: Obj): WPath[] | null {
  const { x, y, width: w, height: h } = o;
  if (o.shape) return null;
  if (o.type === 'ellipse') {
    const rx = w / 2, ry = h / 2, cx = x + rx, cy = y + ry;
    const node = (px: number, py: number, tx: number, ty: number): WNode =>
      ({ p: { x: px, y: py }, in: { x: px - tx, y: py - ty }, out: { x: px + tx, y: py + ty } });
    return [{ closed: true, nodes: [node(cx, y, rx * K, 0), node(x + w, cy, 0, ry * K), node(cx, y + h, -rx * K, 0), node(x, cy, 0, -ry * K)] }];
  }
  if (o.type === 'rect') {
    const r = Math.min(o.radius ?? 0, w / 2, h / 2);
    if (!r) return [{ closed: true, nodes: corners([{ x, y }, { x: x + w, y }, { x: x + w, y: y + h }, { x, y: y + h }]) }];
    const k = r * (1 - K);
    const P = (px: number, py: number) => ({ x: px, y: py });
    return [{
      closed: true,
      nodes: [
        { p: P(x + r, y), in: P(x + k, y) }, { p: P(x + w - r, y), out: P(x + w - k, y) },
        { p: P(x + w, y + r), in: P(x + w, y + k) }, { p: P(x + w, y + h - r), out: P(x + w, y + h - k) },
        { p: P(x + w - r, y + h), in: P(x + w - k, y + h) }, { p: P(x + r, y + h), out: P(x + k, y + h) },
        { p: P(x, y + h - r), in: P(x, y + h - k) }, { p: P(x, y + r), out: P(x, y + k) },
      ],
    }];
  }
  if (o.type === 'polygon' || o.type === 'star') return [{ closed: true, nodes: corners(shapeVertices(o)) }];
  if (o.type === 'line' || o.type === 'arrow') return [{ closed: false, nodes: corners(pathPoints(o)) }];
  if (o.type === 'path' && !o.highlight) {
    const raw = pathPoints(o).map((p) => [p.x, p.y]);
    const p = simplify(raw, Math.max(1, Math.hypot(w, h) / 150)).map(([px, py]) => ({ x: px, y: py }));
    if (p.length < 2) return null;
    // Catmull-Rom handles keep the hand-drawn curve.
    return [{
      closed: false,
      nodes: p.map((q, i): WNode => {
        const a = p[Math.max(0, i - 1)], b = p[Math.min(p.length - 1, i + 1)];
        const dx = (b.x - a.x) / 6, dy = (b.y - a.y) / 6;
        return { p: q, ...(i ? { in: { x: q.x - dx, y: q.y - dy } } : {}), ...(i < p.length - 1 ? { out: { x: q.x + dx, y: q.y + dy } } : {}) };
      }),
    }];
  }
  return null;
}

/** World outlines of anything that can become a path, or null. */
export function outlinesOf(o: Obj): WPath[] | null {
  if (o.type === 'vector') return worldPaths(o);
  const paths = outline(o);
  if (!paths || !o.rotation) return paths;
  const c = center(o), turn = (p: Point) => rotate(p, c, o.rotation);
  return paths.map((path) => ({
    closed: path.closed,
    nodes: path.nodes.map((n) => ({ p: turn(n.p), ...(n.in ? { in: turn(n.in) } : {}), ...(n.out ? { out: turn(n.out) } : {}) })),
  }));
}

/** The same object as an editable path, or null if it has no outline to edit. */
export function toPath(o: Obj): Obj | null {
  const paths = outlinesOf(o);
  if (!paths) return null;
  const { points: _p, sides: _s, radius: _r, flipX: _x, flipY: _y, brush: _b, ...rest } = o;
  return { ...rest, type: 'vector', ...fromWorld(paths) };
}

/** One object from several lines and paths; ends and corners closer than `reach` become shared points. */
export function joinNetwork(objects: Obj[], reach: number): Obj | null {
  const paths = objects.flatMap((o) => outlinesOf(o) ?? []);
  if (objects.length < 2 || paths.length < 2) return null;
  const joints: Point[] = [];
  for (const path of paths)
    for (const n of path.nodes) {
      const to = joints.find((j) => Math.hypot(j.x - n.p.x, j.y - n.p.y) <= reach);
      if (!to) { joints.push(n.p); continue; }
      const dx = to.x - n.p.x, dy = to.y - n.p.y;
      for (const key of ['p', 'in', 'out'] as const) if (n[key]) n[key] = { x: n[key]!.x + dx, y: n[key]!.y + dy };
    }
  const first = objects[0];
  return { ...first, type: 'vector', name: 'Network', points: undefined, shape: undefined, fill: null, flipX: undefined, flipY: undefined, ...fromWorld(paths) };
}

/** Moves every point (with its handles) that sits at `at`, in place. */
export function moveJoint(paths: WPath[], at: Point, dx: number, dy: number) {
  const shared = paths.flatMap((p) => p.nodes).filter((n) => Math.hypot(n.p.x - at.x, n.p.y - at.y) < 0.5);
  for (const n of shared) for (const key of ['p', 'in', 'out'] as const) if (n[key]) n[key] = { x: n[key]!.x + dx, y: n[key]!.y + dy };
}
