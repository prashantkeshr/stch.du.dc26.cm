// The areas a set of joined lines encloses, so each can be coloured on its own.
import type { Obj, Point, RegionFill } from './types';

export interface Face { ring: Point[]; /** the drawn segments around it, which stay the same when points are dragged */ edges: string; area: number }

const STEPS = 24, NEAR = 0.75, LIMIT = 1500;
interface Piece { a: Point; b: Point; id: string }

function pieces(o: Obj): Piece[] {
  const at = (u: number, v: number): Point => ({ x: o.x + u * o.width, y: o.y + v * o.height });
  const out: Piece[] = [];
  (o.paths ?? []).forEach((path, p) => {
    const n = path.nodes.length;
    for (let i = 0; i < (path.closed ? n : n - 1); i++) {
      const s = path.nodes[i], e = path.nodes[(i + 1) % n];
      const a = at(s.u, s.v), d = at(e.u, e.v);
      const b = s.out ? at(...s.out) : a, c = e.in ? at(...e.in) : d;
      const steps = s.out || e.in ? STEPS : 1;
      let from = a;
      for (let k = 1; k <= steps; k++) {
        const t = k / steps, m = 1 - t;
        const to = k === steps ? d : { x: m * m * m * a.x + 3 * m * m * t * b.x + 3 * m * t * t * c.x + t * t * t * d.x, y: m * m * m * a.y + 3 * m * m * t * b.y + 3 * m * t * t * c.y + t * t * t * d.y };
        out.push({ a: from, b: to, id: `${p}.${i}` });
        from = to;
      }
    }
  });
  return out;
}

/** Cuts every piece where another crosses it or ends on it. */
function split(list: Piece[]): Piece[] {
  const cuts = list.map(() => [0, 1]);
  const along = (s: Piece, p: Point) => {
    const dx = s.b.x - s.a.x, dy = s.b.y - s.a.y, len = dx * dx + dy * dy;
    if (!len) return null;
    const t = ((p.x - s.a.x) * dx + (p.y - s.a.y) * dy) / len;
    return t > 0 && t < 1 && Math.hypot(s.a.x + dx * t - p.x, s.a.y + dy * t - p.y) <= NEAR ? t : null;
  };
  for (let i = 0; i < list.length; i++)
    for (let j = i + 1; j < list.length; j++) {
      const p = list[i], q = list[j];
      for (const end of [q.a, q.b]) { const t = along(p, end); if (t !== null) cuts[i].push(t); }
      for (const end of [p.a, p.b]) { const t = along(q, end); if (t !== null) cuts[j].push(t); }
      const rx = p.b.x - p.a.x, ry = p.b.y - p.a.y, sx = q.b.x - q.a.x, sy = q.b.y - q.a.y;
      const det = rx * sy - ry * sx;
      if (Math.abs(det) < 1e-9) continue;
      const t = ((q.a.x - p.a.x) * sy - (q.a.y - p.a.y) * sx) / det, u = ((q.a.x - p.a.x) * ry - (q.a.y - p.a.y) * rx) / det;
      if (t > 0 && t < 1 && u > 0 && u < 1) { cuts[i].push(t); cuts[j].push(u); }
    }
  return list.flatMap((s, i) => {
    const ts = [...cuts[i]].sort((a, b) => a - b);
    const at = (t: number) => ({ x: s.a.x + (s.b.x - s.a.x) * t, y: s.a.y + (s.b.y - s.a.y) * t });
    return ts.slice(1).map((t, k) => ({ a: at(ts[k]), b: at(t), id: s.id }));
  });
}

const known = new WeakMap<Obj, Face[]>();

/** Enclosed areas in the object's own, unturned coordinates, smallest first. */
export function faces(o: Obj): Face[] {
  if (o.type !== 'vector') return [];
  const before = known.get(o);
  if (before) return before;
  const raw = pieces(o);
  const found: Face[] = [];
  if (raw.length <= LIMIT) {
    const points: Point[] = [];
    const vertex = (p: Point) => {
      const i = points.findIndex((q) => Math.hypot(q.x - p.x, q.y - p.y) <= NEAR);
      return i >= 0 ? i : points.push(p) - 1;
    };
    const ids = new Map<string, string>(), next: number[][] = [];
    for (const s of split(raw)) {
      const a = vertex(s.a), b = vertex(s.b);
      if (a === b || ids.has(`${a}>${b}`)) continue;
      ids.set(`${a}>${b}`, s.id);
      ids.set(`${b}>${a}`, s.id);
      (next[a] ??= []).push(b);
      (next[b] ??= []).push(a);
    }
    const angle = (from: number, to: number) => Math.atan2(points[to].y - points[from].y, points[to].x - points[from].x);
    next.forEach((list, v) => list.sort((a, b) => angle(v, a) - angle(v, b)));
    const walked = new Set<string>();
    for (const start of ids.keys()) {
      if (walked.has(start)) continue;
      const trail: [number, number][] = [];
      let [a, b] = start.split('>').map(Number);
      while (!walked.has(`${a}>${b}`)) {
        walked.add(`${a}>${b}`);
        trail.push([a, b]);
        // Turn as sharply as possible the same way each time: that keeps to one area.
        const list = next[b], at = list.indexOf(a);
        [a, b] = [b, list[(at - 1 + list.length) % list.length]];
      }
      const ring = trail.map(([v]) => points[v]);
      const area = ring.reduce((sum, p, i) => { const q = ring[(i + 1) % ring.length]; return sum + p.x * q.y - q.x * p.y; }, 0) / 2;
      // The walk around the outside runs the other way, so its area is not positive.
      if (area <= 1) continue;
      // A line that only sticks into the area is walked both ways and is not part of its border.
      const both = new Set(trail.map(([v, w]) => `${v}>${w}`));
      const edges = [...new Set(trail.filter(([v, w]) => !both.has(`${w}>${v}`)).map(([v, w]) => ids.get(`${v}>${w}`)!))].sort().join(',');
      found.push({ ring, edges, area });
    }
  }
  found.sort((a, b) => a.area - b.area);
  known.set(o, found);
  return found;
}

const inside = (p: Point, ring: Point[]) => ring.reduce((odd, a, i) => {
  const b = ring[(i + 1) % ring.length];
  return a.y > p.y !== b.y > p.y && p.x < a.x + ((p.y - a.y) / (b.y - a.y)) * (b.x - a.x) ? !odd : odd;
}, false);

/** The smallest area under a point given in the object's unturned coordinates. */
export const faceAt = (o: Obj, p: Point): Face | undefined => faces(o).find((f) => inside(p, f.ring));

/** Whether colour goes to areas one by one: several lines, or one line that crosses itself. */
export const isNetwork = (o: Obj) => o.type === 'vector' && ((o.paths?.length ?? 0) > 1 ? faces(o).length > 0 : faces(o).length > 1);

/** The area each stored colour belongs to now. */
function match(o: Obj, r: RegionFill): Face | undefined {
  const seed = { x: o.x + r.at[0] * o.width, y: o.y + r.at[1] * o.height };
  const same = faces(o).filter((f) => f.edges === r.edges);
  return same.length === 1 ? same[0] : same.find((f) => inside(seed, f.ring)) ?? faceAt(o, seed);
}

/** What to paint, largest first so that an area inside another stays on top. */
export function regionShapes(o: Obj): { ring: Point[]; fill: string }[] {
  return (o.regions ?? []).flatMap((r) => { const f = match(o, r); return f ? [{ ring: f.ring, fill: r.fill, area: f.area }] : []; })
    .sort((a, b) => b.area - a.area).map(({ ring, fill }) => ({ ring, fill }));
}

/** The colours after the bucket is used at a point; the same colour twice takes it off. Null off every area. */
export function paintRegion(o: Obj, p: Point, color: string): RegionFill[] | null {
  const face = faceAt(o, p);
  if (!face) return null;
  const others = (o.regions ?? []).filter((r) => match(o, r) !== face);
  const had = (o.regions ?? []).find((r) => match(o, r) === face);
  if (had?.fill === color) return others;
  return [...others, { edges: face.edges, at: [(p.x - o.x) / (o.width || 1), (p.y - o.y) / (o.height || 1)] as [number, number], fill: color }].slice(-200);
}

export const ringPath = (ring: Point[]) => `M${ring.map((p) => `${Math.round(p.x * 100) / 100} ${Math.round(p.y * 100) / 100}`).join('L')}Z`;
