import { isCutAway } from './cuts';
import { flattenPaths, worldPaths } from './path';
import type { Box, Obj, Point } from './types';

export const rad = (deg: number) => (deg * Math.PI) / 180;

export function rotate(p: Point, c: Point, deg: number): Point {
  if (!deg) return p;
  const cos = Math.cos(rad(deg));
  const sin = Math.sin(rad(deg));
  const dx = p.x - c.x;
  const dy = p.y - c.y;
  return { x: c.x + dx * cos - dy * sin, y: c.y + dx * sin + dy * cos };
}

export const center = (b: Box): Point => ({ x: b.x + b.width / 2, y: b.y + b.height / 2 });

export function boxFromPoints(pts: Point[]): Box {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const p of pts) {
    x0 = Math.min(x0, p.x);
    y0 = Math.min(y0, p.y);
    x1 = Math.max(x1, p.x);
    y1 = Math.max(y1, p.y);
  }
  return pts.length ? { x: x0, y: y0, width: x1 - x0, height: y1 - y0 } : { x: 0, y: 0, width: 0, height: 0 };
}

export function corners(b: Box, rotation = 0): Point[] {
  const c = center(b);
  return [
    { x: b.x, y: b.y },
    { x: b.x + b.width, y: b.y },
    { x: b.x + b.width, y: b.y + b.height },
    { x: b.x, y: b.y + b.height },
  ].map((p) => rotate(p, c, rotation));
}

const boundsCache = new WeakMap<Obj, Box>();
/** Axis-aligned bounds of one object's own box, including its rotation. */
export function objBounds(o: Obj): Box {
  let b = boundsCache.get(o);
  if (!b) {
    b = o.rotation ? boxFromPoints(corners(o, o.rotation)) : { x: o.x, y: o.y, width: o.width, height: o.height };
    boundsCache.set(o, b);
  }
  return b;
}

export function union(boxes: Box[]): Box {
  return boxFromPoints(boxes.flatMap((b) => [{ x: b.x, y: b.y }, { x: b.x + b.width, y: b.y + b.height }]));
}

export const intersects = (a: Box, b: Box) =>
  a.x <= b.x + b.width && a.x + a.width >= b.x && a.y <= b.y + b.height && a.y + a.height >= b.y;

export const contains = (outer: Box, p: Point) =>
  p.x >= outer.x && p.x <= outer.x + outer.width && p.y >= outer.y && p.y <= outer.y + outer.height;

export const containsBox = (outer: Box, b: Box) =>
  b.x >= outer.x && b.y >= outer.y && b.x + b.width <= outer.x + outer.width && b.y + b.height <= outer.y + outer.height;

export function segmentDistance(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = dx * dx + dy * dy;
  const t = len ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len)) : 0;
  return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
}

export function inPolygon(p: Point, poly: Point[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

/** Vertices of a regular polygon or star inscribed in the object's box, unrotated. */
export function shapeVertices(o: Obj): Point[] {
  const n = o.sides ?? (o.type === 'star' ? 5 : 3);
  const steps = o.type === 'star' ? n * 2 : n;
  const raw = Array.from({ length: steps }, (_, i) => {
    const a = -Math.PI / 2 + (i * Math.PI * 2) / steps;
    const r = o.type === 'star' && i % 2 ? 0.45 : 1;
    return { x: Math.cos(a) * r, y: Math.sin(a) * r };
  });
  const b = boxFromPoints(raw);
  return raw.map((p) => {
    const u = (p.x - b.x) / b.width, v = (p.y - b.y) / b.height;
    return { x: o.x + (o.flipX ? 1 - u : u) * o.width, y: o.y + (o.flipY ? 1 - v : v) * o.height };
  });
}

export const pathPoints = (o: Obj): Point[] =>
  (o.points ?? []).map(([u, v]) => ({ x: o.x + u * o.width, y: o.y + v * o.height }));

/** Is world point p on the object? `tol` is in world units. */
export function hitObj(o: Obj, p: Point, tol: number): boolean {
  // A click goes through a place that has been cut away.
  if (isCutAway(o, p)) return false;
  const q = rotate(p, center(o), -o.rotation);
  const half = tol + (o.stroke?.width ?? 0) / 2;
  if (o.type === 'line' || o.type === 'arrow' || o.type === 'path' || o.type === 'connector') {
    const pts = pathPoints(o);
    if (pts.length === 1) return Math.hypot(q.x - pts[0].x, q.y - pts[0].y) <= half;
    return pts.some((a, i) => i > 0 && segmentDistance(q, pts[i - 1], a) <= half);
  }
  const grown = { x: o.x - tol, y: o.y - tol, width: o.width + tol * 2, height: o.height + tol * 2 };
  if (!contains(grown, q)) return false;
  if (o.type === 'vector') {
    // q is already unrotated, so test against the outline as if the object were too.
    const paths = flattenPaths(worldPaths({ ...o, rotation: 0 }));
    const inside = paths.filter((p) => inPolygon(q, p)).length % 2 === 1;
    if (inside && (o.fill || o.gradient || o.text)) return true;
    return paths.some((p) => p.some((a, i) => i > 0 && segmentDistance(q, p[i - 1], a) <= half));
  }
  if (o.type === 'text' || o.type === 'image' || o.type === 'frame' || o.type === 'group' || o.text) return true;
  let outline: Point[];
  if (o.type === 'ellipse') {
    const c = center(o);
    outline = Array.from({ length: 48 }, (_, i) => ({
      x: c.x + (Math.cos((i / 48) * Math.PI * 2) * o.width) / 2,
      y: c.y + (Math.sin((i / 48) * Math.PI * 2) * o.height) / 2,
    }));
  } else if (o.type === 'polygon' || o.type === 'star') outline = shapeVertices(o);
  else outline = corners(o);
  if (o.fill && inPolygon(q, outline)) return true;
  return outline.some((a, i) => segmentDistance(q, outline[(i + outline.length - 1) % outline.length], a) <= half);
}

/** Ramer–Douglas–Peucker: drops points that do not change a stroke's shape. */
export function simplify(pts: number[][], eps: number): number[][] {
  if (pts.length < 3) return pts;
  const a = { x: pts[0][0], y: pts[0][1] };
  const b = { x: pts[pts.length - 1][0], y: pts[pts.length - 1][1] };
  let max = 0, at = 0;
  for (let i = 1; i < pts.length - 1; i++) {
    const d = segmentDistance({ x: pts[i][0], y: pts[i][1] }, a, b);
    if (d > max) { max = d; at = i; }
  }
  if (max <= eps) return [pts[0], pts[pts.length - 1]];
  return [...simplify(pts.slice(0, at + 1), eps).slice(0, -1), ...simplify(pts.slice(at), eps)];
}

/** Box and normalised end points for a straight line from a to b. */
export function lineGeometry(a: Point, b: Point): { x: number; y: number; width: number; height: number; rotation: number; points: number[][] } {
  const box = boxFromPoints([a, b]);
  const u = (p: Point) => [box.width ? (p.x - box.x) / box.width : 0, box.height ? (p.y - box.y) / box.height : 0];
  return { ...box, rotation: 0, points: [u(a), u(b)] };
}

export const pressurePoints = (o: Obj) => (o.points ?? []).map(([u, v, p]) => ({ x: o.x + u * o.width, y: o.y + v * o.height, p: p ?? 0.5 }));
