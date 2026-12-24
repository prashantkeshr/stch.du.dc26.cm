// Deterministic shape recognition: fit a few templates to a stroke and keep the closest, if close enough.
import { createObj } from './factory';
import { boxFromPoints, center, lineGeometry, rotate, segmentDistance, simplify , shapeVertices } from './geometry';
import type { Box, Obj, Point } from './types';

export type ShapeKind = 'line' | 'arrow' | 'ellipse' | 'circle' | 'rect' | 'roundrect' | 'triangle' | 'pentagon' | 'hexagon' | 'diamond';
export interface Recognized { kind: ShapeKind; box: Box; rotation: number; points?: Point[] }
export const SHAPE_NAMES: Record<ShapeKind, string> = { pentagon: 'pentagon', hexagon: 'hexagon',
  line: 'line', arrow: 'arrow', ellipse: 'ellipse', circle: 'circle', rect: 'rectangle',
  roundrect: 'rounded rectangle', triangle: 'triangle', diamond: 'diamond',
};

const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const length = (p: Point[]) => p.reduce((s, q, i) => (i ? s + dist(q, p[i - 1]) : 0), 0);

function resample(p: Point[], count: number): Point[] {
  const step = length(p) / (count - 1);
  const out = [p[0]];
  let carry = 0;
  for (let i = 1; i < p.length; i++) {
    let a = p[i - 1];
    let d = dist(a, p[i]);
    while (carry + d >= step && d > 0 && out.length < count) {
      const t = (step - carry) / d;
      a = { x: a.x + (p[i].x - a.x) * t, y: a.y + (p[i].y - a.y) * t };
      out.push(a);
      d = dist(a, p[i]);
      carry = 0;
    }
    carry += d;
  }
  while (out.length < count) out.push(p[p.length - 1]);
  return out;
}

const toOutline = (p: Point, o: Point[]) => Math.min(...o.map((a, i) => segmentDistance(p, o[(i + o.length - 1) % o.length], a)));
/** Mean distance both ways, so a stroke covering only part of a template scores badly. */
const error = (stroke: Point[], outline: Point[]) => {
  const ring = resample([...outline, outline[0]], 64);
  const back = ring.reduce((s, p) => s + toOutline(p, stroke), 0) / ring.length;
  const there = stroke.reduce((s, p) => s + toOutline(p, outline), 0) / stroke.length;
  return (back + there) / 2;
};

const ellipse = (b: Box) => Array.from({ length: 48 }, (_, i) => ({
  x: b.x + b.width / 2 + (Math.cos((i / 48) * Math.PI * 2) * b.width) / 2,
  y: b.y + b.height / 2 + (Math.sin((i / 48) * Math.PI * 2) * b.height) / 2,
}));
function rounded(b: Box, r: number): Point[] {
  const out: Point[] = [];
  const corner = (cx: number, cy: number, from: number) => {
    for (let i = 0; i <= 6; i++) {
      const a = from + (i / 6) * (Math.PI / 2);
      out.push({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r });
    }
  };
  corner(b.x + b.width - r, b.y + r, -Math.PI / 2);
  corner(b.x + b.width - r, b.y + b.height - r, 0);
  corner(b.x + r, b.y + b.height - r, Math.PI / 2);
  corner(b.x + r, b.y + r, Math.PI);
  return out;
}

function largestTriangle(p: Point[]): Point[] {
  let best = 0, found = [p[0], p[1], p[2]];
  for (let i = 0; i < p.length; i += 1)
    for (let j = i + 1; j < p.length; j++)
      for (let k = j + 1; k < p.length; k++) {
        const area = Math.abs((p[j].x - p[i].x) * (p[k].y - p[i].y) - (p[k].x - p[i].x) * (p[j].y - p[i].y));
        if (area > best) { best = area; found = [p[i], p[j], p[k]]; }
      }
  return found;
}

export function recognize(raw: Point[]): Recognized | null {
  if (raw.length < 2) return null;
  const bounds = boxFromPoints(raw);
  const diag = Math.hypot(bounds.width, bounds.height);
  if (diag < 24) return null;
  const pts = resample(raw, 64);
  const a = raw[0], z = raw[raw.length - 1];
  const closed = dist(a, z) < Math.min(0.2 * length(raw), 0.35 * diag);

  if (!closed) {
    const chord = dist(a, z);
    if (Math.max(...pts.map((p) => segmentDistance(p, a, z))) < 0.07 * chord)
      return { kind: 'line', box: bounds, rotation: 0, points: [a, z] };
    // Arrow: one straight shaft, then every later corner stays near its tip.
    const corners = simplify(raw.map((p) => [p.x, p.y]), 0.05 * diag).map(([x, y]) => ({ x, y }));
    const [from, tip, ...head] = corners;
    if (head.length >= 2 && head.every((p) => dist(p, tip) < 0.45 * dist(from, tip)))
      return { kind: 'arrow', box: bounds, rotation: 0, points: [from, tip] };
    return null;
  }

  const c = center(bounds);
  const boxAt = (deg: number) => boxFromPoints(pts.map((p) => rotate(p, c, -deg)));
  let tilt = 0, area = Infinity;
  for (let deg = -44; deg <= 45; deg++) {
    const b = boxAt(deg);
    if (b.width * b.height < area) { area = b.width * b.height; tilt = deg; }
  }
  if (Math.abs(tilt) < 8) tilt = 0;

  const fits: (Recognized & { err: number })[] = [];
  const add = (kind: ShapeKind, box: Box, rotation: number, outline: Point[], stroke: Point[], points?: Point[]) =>
    fits.push({ kind, box, rotation, points, err: error(stroke, outline) / diag });
  for (const deg of new Set([0, tilt])) {
    const stroke = pts.map((p) => rotate(p, c, -deg));
    const b = boxFromPoints(stroke);
    // The box was measured in the turned frame; put its centre back into world space.
    const mid = rotate(center(b), c, deg);
    const world = { x: mid.x - b.width / 2, y: mid.y - b.height / 2, width: b.width, height: b.height };
    const rect = [{ x: b.x, y: b.y }, { x: b.x + b.width, y: b.y }, { x: b.x + b.width, y: b.y + b.height }, { x: b.x, y: b.y + b.height }];
    add('ellipse', world, deg, ellipse(b), stroke);
    add('rect', world, deg, rect, stroke);
    add('roundrect', world, deg, rounded(b, 0.25 * Math.min(b.width, b.height)), stroke);
    if (deg === 0) {
      const m = center(b);
      add('diamond', world, 0, [{ x: m.x, y: b.y }, { x: b.x + b.width, y: m.y }, { x: m.x, y: b.y + b.height }, { x: b.x, y: m.y }], stroke);
      const tri = largestTriangle(resample(pts, 40));
      add('triangle', bounds, 0, tri, pts, tri);
      for (const [n, kind] of [[5, 'pentagon'], [6, 'hexagon']] as const) {
        // Drawn either point-up or flat-topped; the box is the shape's own.
        for (const turn of n === 6 ? [0, 30] : [0]) {
          const s2 = turn ? pts.map((p) => rotate(p, c, -turn)) : pts;
          const bb = boxFromPoints(s2), mid = rotate(center(bb), c, turn);
          const at = { x: mid.x - bb.width / 2, y: mid.y - bb.height / 2, width: bb.width, height: bb.height };
          add(kind, at, turn, shapeVertices(createObj('polygon', { ...bb, sides: n })), s2);
        }
      }
    }
  }
  fits.sort((x, y) => x.err - y.err);
  let best = fits[0];
  if (best.kind === 'roundrect') {
    const sharp = fits.find((f) => f.kind === 'rect' && f.rotation === best.rotation)!;
    if (best.err > sharp.err * 0.75) best = sharp;
  }
  if (best.err > 0.035) return null;
  const { err: _err, ...found } = best;
  const { width: w, height: h } = found.box;
  if (found.kind === 'ellipse' && Math.abs(w - h) / Math.max(w, h) < 0.18) {
    const side = (w + h) / 2;
    return { kind: 'circle', rotation: 0, box: { x: found.box.x + (w - side) / 2, y: found.box.y + (h - side) / 2, width: side, height: side } };
  }
  return found;
}

/** The editable object that replaces a recognised stroke, keeping its id, place in the tree and ink. */
export function shapeFrom(r: Recognized, source: Obj): Obj {
  const keep = { id: source.id, parentId: source.parentId, stroke: source.stroke, opacity: source.opacity, fill: null, rotation: r.rotation };
  if (r.kind === 'line' || r.kind === 'arrow')
    return createObj(r.kind, { ...keep, ...lineGeometry(r.points![0], r.points![1]) });
  if (r.kind === 'triangle') {
    const b = boxFromPoints(r.points!);
    const nodes = r.points!.map((p) => ({ u: (p.x - b.x) / b.width, v: (p.y - b.y) / b.height }));
    return createObj('vector', { ...keep, ...b, name: 'Triangle', paths: [{ nodes, closed: true }] });
  }
  if (r.kind === 'ellipse' || r.kind === 'circle') return createObj('ellipse', { ...keep, ...r.box });
  if (r.kind === 'diamond') return createObj('polygon', { ...keep, ...r.box, sides: 4, name: 'Diamond' });
  if (r.kind === 'pentagon' || r.kind === 'hexagon')
    return createObj('polygon', { ...keep, ...r.box, sides: r.kind === 'pentagon' ? 5 : 6, name: r.kind === 'pentagon' ? 'Pentagon' : 'Hexagon' });
  return createObj('rect', { ...keep, ...r.box, radius: r.kind === 'roundrect' ? Math.round(0.25 * Math.min(r.box.width, r.box.height)) : undefined });
}
