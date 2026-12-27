// Isometric drawing, extrusion and simple 3D solids, all drawn as flat shaded shapes.
import { createObj } from './factory';
import { flattenPaths, fromWorld, outlinesOf } from './path';
import { snapPerspective } from './sketch';
import type { Obj, Point } from './types';

/** Ends a straight stroke along the nearest isometric direction: upright, or 30 degrees either way. */
export function snapIso(start: Point, to: Point): Point {
  // Three very far vanishing points make three parallel directions.
  return snapPerspective(start, to, [90, 30, 150].map((deg) => ({ x: start.x + Math.cos((deg * Math.PI) / 180) * 1e7, y: start.y - Math.sin((deg * Math.PI) / 180) * 1e7 })));
}

function shade(color: string, light: number) {
  const k = 0.35 + 0.8 * Math.max(0, light);
  return `#${[1, 3, 5].map((i) => Math.round(Math.min(255, parseInt(color.slice(i, i + 2), 16) * k)).toString(16).padStart(2, '0')).join('')}`;
}
const face = (pts: Point[], fill: string, name: string) =>
  createObj('vector', { name, fill, stroke: { color: fill, width: 0.5, dash: 'solid' }, ...fromWorld([{ closed: true, nodes: pts.map((p) => ({ p })) }]) });

/**
 * The sides seen when a flat shape is given depth, going up and to the right. Draw them beneath the
 * shape, which stays as the front.
 */
export function extrude(o: Obj, depth: number): Obj[] | null {
  const paths = outlinesOf(o);
  if (!paths) return null;
  const dx = Math.cos(Math.PI / 6) * depth, dy = -Math.sin(Math.PI / 6) * depth;
  const base = /^#[0-9a-f]{6}$/i.test(o.fill ?? '') ? o.fill! : '#9aa0ae';
  const made: { far: number; o: Obj }[] = [];
  for (const ring of flattenPaths(paths)) {
    const pts = ring;
    if (pts.length < 3) continue;
    const area = pts.reduce((s, p, i) => { const q = pts[(i + 1) % pts.length]; return s + p.x * q.y - q.x * p.y; }, 0);
    let run: Point[] = [], light = 0;
    const flush = () => {
      if (run.length < 2) return;
      const back = run.map((p) => ({ x: p.x + dx, y: p.y + dy })).reverse();
      const mid = run[Math.floor(run.length / 2)];
      made.push({ far: mid.x * dx + mid.y * dy, o: face([...run, ...back], shade(base, light), `${o.name} side`) });
      run = [];
    };
    pts.forEach((a, i) => {
      const b = pts[(i + 1) % pts.length];
      const len = Math.hypot(b.x - a.x, b.y - a.y);
      if (!len) return;
      // The edge's outward direction: only edges facing the depth direction can be seen.
      const sign = area > 0 ? 1 : -1, nx = (sign * (b.y - a.y)) / len, ny = (-sign * (b.x - a.x)) / len;
      if (nx * dx + ny * dy <= 1e-6) return flush();
      const next = 0.25 + 0.6 * Math.max(0, -ny) + 0.2 * Math.max(0, nx);
      // Nearly the same slant joins the same face, so curves come out smooth.
      if (run.length && Math.abs(next - light) > 0.12) flush();
      if (!run.length) { run.push(a); light = next; }
      run.push(b);
    });
    flush();
  }
  return made.length ? made.sort((a, b) => a.far - b.far).map((m) => m.o) : null;
}

export const SOLIDS = [['box', 'Box'], ['cylinder', 'Cylinder'], ['cone', 'Cone'], ['pyramid', 'Pyramid'], ['prism', 'Triangular prism'], ['sphere', 'Ball'], ['torus', 'Ring']] as const;
export type SolidKind = (typeof SOLIDS)[number][0];
type V = [number, number, number];
export interface Mesh { points: V[]; faces: number[][] }

/** A shape about one unit across, centred, with faces wound so their normals point outward. */
export function mesh(kind: SolidKind): Mesh {
  const points: V[] = [], faces: number[][] = [];
  const ring = (n: number, r: number, y: number, turn = 0) => Array.from({ length: n }, (_, i) => points.push([Math.cos((i / n) * Math.PI * 2 + turn) * r, y, Math.sin((i / n) * Math.PI * 2 + turn) * r]) - 1);
  const band = (a: number[], b: number[]) => a.forEach((_, i) => { const j = (i + 1) % a.length; faces.push([a[i], a[j], b[j], b[i]]); });
  if (kind === 'box' || kind === 'prism' || kind === 'cylinder') {
    const n = kind === 'box' ? 4 : kind === 'prism' ? 3 : 24;
    const r = kind === 'box' ? Math.SQRT1_2 : 0.55, turn = kind === 'box' ? Math.PI / 4 : -Math.PI / 2;
    const top = ring(n, r, 0.5, turn), bottom = ring(n, r, -0.5, turn);
    band(top, bottom);
    faces.push([...top].reverse(), bottom);
  } else if (kind === 'cone' || kind === 'pyramid') {
    const n = kind === 'cone' ? 24 : 4;
    const base = ring(n, kind === 'cone' ? 0.55 : Math.SQRT1_2, -0.5, kind === 'cone' ? 0 : Math.PI / 4);
    const tip = points.push([0, 0.6, 0]) - 1;
    base.forEach((a, i) => faces.push([tip, base[(i + 1) % n], a]));
    faces.push(base);
  } else if (kind === 'sphere') {
    const rows = Array.from({ length: 11 }, (_, k) => { const lat = Math.PI / 2 - ((k + 1) * Math.PI) / 12; return ring(24, Math.cos(lat) * 0.6, Math.sin(lat) * 0.6); });
    const north = points.push([0, 0.6, 0]) - 1, south = points.push([0, -0.6, 0]) - 1;
    for (let i = 0; i < 24; i++) { faces.push([north, rows[0][(i + 1) % 24], rows[0][i]]); faces.push([south, rows[10][i], rows[10][(i + 1) % 24]]); }
    for (let k = 0; k < 10; k++) band(rows[k], rows[k + 1]);
  } else {
    const around = Array.from({ length: 24 }, (_, i) => {
      const a = (i / 24) * Math.PI * 2;
      return Array.from({ length: 12 }, (_, j) => { const b = (j / 12) * Math.PI * 2, r = 0.45 + Math.cos(b) * 0.18; return points.push([Math.cos(a) * r, Math.sin(b) * 0.18, Math.sin(a) * r]) - 1; });
    });
    around.forEach((col, i) => { const next = around[(i + 1) % 24]; col.forEach((p, j) => faces.push([p, col[(j + 1) % 12], next[(j + 1) % 12], next[j]])); });
  }
  return { points, faces };
}

export interface View3d { yaw: number; pitch: number; size: number; color: string; at: Point }
/** The faces that look toward the viewer, furthest first, each shaded by how it faces the light. */
export function render(m: Mesh, v: View3d): Obj[] {
  const a = (v.yaw * Math.PI) / 180, b = (v.pitch * Math.PI) / 180;
  const turned = m.points.map(([x, y, z]): V => {
    const x1 = x * Math.cos(a) + z * Math.sin(a), z1 = -x * Math.sin(a) + z * Math.cos(a);
    return [x1, y * Math.cos(b) - z1 * Math.sin(b), y * Math.sin(b) + z1 * Math.cos(b)];
  });
  const light: V = [-0.4, 0.75, 0.53];
  return m.faces.flatMap((f) => {
    const [p, q, r] = [turned[f[0]], turned[f[1]], turned[f[2]]];
    const u = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], w = [r[0] - p[0], r[1] - p[1], r[2] - p[2]];
    const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    const len = Math.hypot(...n) || 1;
    if (n[2] / len <= 0.001) return [];
    const bright = (n[0] * light[0] + n[1] * light[1] + n[2] * light[2]) / len;
    const depth = f.reduce((s, i) => s + turned[i][2], 0) / f.length;
    return [{ depth, o: face(f.map((i) => ({ x: v.at.x + turned[i][0] * v.size, y: v.at.y - turned[i][1] * v.size })), shade(v.color, bright), 'Face') }];
  }).sort((x, y) => x.depth - y.depth).map((x) => x.o);
}

export const toObj = (m: Mesh) => [...m.points.map((p) => `v ${p.map((c) => c.toFixed(5)).join(' ')}`), ...m.faces.map((f) => `f ${f.map((i) => i + 1).join(' ')}`)].join('\n') + '\n';
