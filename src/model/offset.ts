// Offsetting outlines, arcs, and drawing against a ruler.
import type { Obj, Point } from './types';

const signedArea = (r: Point[]) => r.reduce((n, p, i) => { const q = r[(i + 1) % r.length]; return n + p.x * q.y - q.x * p.y; }, 0) / 2;
const unit = (a: Point, b: Point) => { const l = Math.hypot(b.x - a.x, b.y - a.y) || 1; return { x: (b.x - a.x) / l, y: (b.y - a.y) / l }; };

/** The join of two offset edges at p. Sharp corners are limited so they cannot shoot away. */
function miter(prev: Point, p: Point, next: Point, d: number): Point {
  const a = unit(prev, p), b = unit(p, next);
  const n1 = { x: a.y, y: -a.x }, n2 = { x: b.y, y: -b.x };
  const k = d / Math.max(0.25, 1 + n1.x * n2.x + n1.y * n2.y);
  return { x: p.x + (n1.x + n2.x) * k, y: p.y + (n1.y + n2.y) * k };
}

/** Grows a closed outline by d, or shrinks it when d is negative. */
export function offsetRing(ring: Point[], d: number): Point[] {
  const r = ring.filter((p, i) => Math.hypot(p.x - ring[(i + 1) % ring.length].x, p.y - ring[(i + 1) % ring.length].y) > 1e-6);
  const by = signedArea(r) >= 0 ? d : -d;
  return r.map((p, i) => miter(r[(i + r.length - 1) % r.length], p, r[(i + 1) % r.length], by));
}

/** The filled outline of an open line of the given width. */
export function strokeRing(line: Point[], width: number): Point[] {
  const l = line.filter((p, i) => !i || Math.hypot(p.x - line[i - 1].x, p.y - line[i - 1].y) > 1e-6);
  if (l.length < 2) return [];
  const side = (pts: Point[]) => pts.map((p, i) => {
    const prev = pts[i - 1] ?? { x: 2 * p.x - pts[i + 1].x, y: 2 * p.y - pts[i + 1].y };
    const next = pts[i + 1] ?? { x: 2 * p.x - pts[i - 1].x, y: 2 * p.y - pts[i - 1].y };
    return miter(prev, p, next, width / 2);
  });
  return [...side(l), ...side([...l].reverse())];
}

export function arcPoints(cx: number, cy: number, r: number, from: number, to: number): Point[] {
  const steps = Math.max(2, Math.ceil(Math.abs(to - from) / 4));
  return Array.from({ length: steps + 1 }, (_, i) => {
    const a = ((from + ((to - from) * i) / steps) * Math.PI) / 180;
    return { x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) };
  });
}

/** A point near the top edge of a ruler lands exactly on it. */
export function ruled(p: Point, objects: Obj[], reach = 14): Point {
  for (const o of objects) {
    if (o.shape !== 'ruler' || !o.visible) continue;
    const c = { x: o.x + o.width / 2, y: o.y + o.height / 2 };
    const a = (o.rotation * Math.PI) / 180, cos = Math.cos(a), sin = Math.sin(a);
    const u = (p.x - c.x) * cos + (p.y - c.y) * sin, v = -(p.x - c.x) * sin + (p.y - c.y) * cos;
    if (Math.abs(u) > o.width / 2 + reach || Math.abs(v + o.height / 2) > reach) continue;
    const edge = -o.height / 2;
    return { x: c.x + u * cos - edge * sin, y: c.y + u * sin + edge * cos };
  }
  return p;
}

/** The ruler whose body a point is on, clear of the edge that guides strokes, so dragging there moves it. */
export function rulerBody(p: Point, objects: Obj[], reach = 14): Obj | undefined {
  return objects.find((o) => {
    if (o.shape !== 'ruler' || !o.visible || o.locked) return false;
    const a = (o.rotation * Math.PI) / 180, x = p.x - (o.x + o.width / 2), y = p.y - (o.y + o.height / 2);
    const u = x * Math.cos(a) + y * Math.sin(a), v = -x * Math.sin(a) + y * Math.cos(a);
    return Math.abs(u) <= o.width / 2 && v <= o.height / 2 && v > Math.min(reach - o.height / 2, o.height / 4);
  });
}
