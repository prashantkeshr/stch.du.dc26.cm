// Flip, skew, select-alike, sums typed into number boxes and curved-text presets.
import { boxFromPoints } from './geometry';
import { fromWorld, toPath, worldPaths } from './path';
import type { Obj, Page, Point } from './types';

export function flipObjects(page: Page, ids: string[], axis: 'x' | 'y'): Page {
  const all: Obj[] = [];
  const gather = (id: string) => { const o = page.objects[id]; if (o) { all.push(o); o.children?.forEach(gather); } };
  ids.forEach(gather);
  if (!all.length) return page;
  const box = boxFromPoints(ids.flatMap((id) => { const o = page.objects[id]; return o ? [{ x: o.x, y: o.y }, { x: o.x + o.width, y: o.y + o.height }] : []; }));
  const x = axis === 'x';
  const mirror = (v: number) => (x ? 2 * box.x + box.width - v : 2 * box.y + box.height - v);
  const objects = { ...page.objects };
  for (const o of all) {
    const next: Obj = { ...o, rotation: (360 - o.rotation) % 360 };
    if (x) next.x = mirror(o.x + o.width); else next.y = mirror(o.y + o.height);
    if (o.conn) {
      const end = <T extends Point>(e: T): T => (x ? { ...e, x: mirror(e.x) } : { ...e, y: mirror(e.y) });
      next.conn = { ...o.conn, a: end(o.conn.a), b: end(o.conn.b) };
    }
    if (o.points) next.points = o.points.map(([u, v, ...rest]) => (x ? [1 - u, v, ...rest] : [u, 1 - v, ...rest]));
    if (o.cuts) next.cuts = o.cuts.map((c) => ({ ...c, pts: c.pts.map(([u, v]): [number, number] => (x ? [1 - u, v] : [u, 1 - v])) }));
    if (o.curve) next.curve = o.curve.map(([u, v]) => (x ? [1 - u, v] : [u, 1 - v]));
    if (o.corners) { const [a, b, c, d] = o.corners; next.corners = x ? [b, a, d, c] : [d, c, b, a]; }
    if (o.gradient) next.gradient = { ...o.gradient, angle: ((x ? 180 : 360) - o.gradient.angle + 360) % 360 };
    // Outlines with a direction are mirrored as they are drawn. Words stay readable.
    if (o.type === 'vector' || o.type === 'image' || o.type === 'polygon' || o.type === 'star' || o.shape) {
      if (x) next.flipX = !o.flipX; else next.flipY = !o.flipY;
    }
    objects[o.id] = next;
  }
  return { ...page, objects };
}

/** The object slanted by the given angles, as an outline; null if it has none. */
export function skewObject(o: Obj, degX: number, degY: number): Obj | null {
  const path = toPath(o);
  if (!path) return null;
  const paths = worldPaths(path);
  const b = boxFromPoints(paths.flatMap((p) => p.nodes.map((n) => n.p)));
  const cx = b.x + b.width / 2, cy = b.y + b.height / 2;
  const tx = Math.tan((Math.max(-75, Math.min(75, degX)) * Math.PI) / 180), ty = Math.tan((Math.max(-75, Math.min(75, degY)) * Math.PI) / 180);
  const slant = (p: Point) => ({ x: p.x + tx * (p.y - cy), y: p.y + ty * (p.x - cx) });
  return {
    ...path, flipX: undefined, flipY: undefined,
    ...fromWorld(paths.map((p) => ({ closed: p.closed, nodes: p.nodes.map((n) => ({ p: slant(n.p), ...(n.in ? { in: slant(n.in) } : {}), ...(n.out ? { out: slant(n.out) } : {}) })) }))),
  };
}

export function sameAs(page: Page, id: string, what: 'colour' | 'type'): string[] {
  const like = page.objects[id];
  if (!like) return [];
  const paint = (o: Obj) => (o.type === 'line' || o.type === 'arrow' || o.type === 'path' ? o.stroke?.color : o.fill)?.toLowerCase();
  return Object.values(page.objects)
    .filter((o) => o.visible && !o.locked && (what === 'type' ? o.type === like.type && o.shape === like.shape : paint(o) !== undefined && paint(o) === paint(like)))
    .map((o) => o.id);
}

/** + - * / and brackets, read by hand so nothing typed is ever run. Null when it is not a sum. */
export function evaluate(text: string): number | null {
  const tokens = text.replace(/\s+/g, '').match(/\d+\.?\d*|\.\d+|[-+*/()]|./g);
  if (!tokens || tokens.length > 200) return null;
  let at = 0;
  const factor = (): number => {
    const t = tokens[at++];
    if (t === '-') return -factor();
    if (t === '+') return factor();
    if (t === '(') { const v = sum(); return tokens[at++] === ')' ? v : NaN; }
    return t && /^[\d.]+$/.test(t) ? Number(t) : NaN;
  };
  const term = (): number => {
    let v = factor();
    while (tokens[at] === '*' || tokens[at] === '/') v = tokens[at++] === '*' ? v * factor() : v / factor();
    return v;
  };
  const sum = (): number => {
    let v = term();
    while (tokens[at] === '+' || tokens[at] === '-') v = tokens[at++] === '+' ? v + term() : v - term();
    return v;
  };
  const value = sum();
  return at === tokens.length && Number.isFinite(value) ? value : null;
}

export type CurveName = 'straight' | 'arch' | 'smile' | 'wave' | 'circle';

export function curvePreset(name: CurveName): number[][] | undefined {
  const along = (f: (t: number) => [number, number]) => Array.from({ length: 41 }, (_, i) => f(i / 40).map((v) => +v.toFixed(4)));
  if (name === 'arch') return along((t) => [t, 0.9 - 0.7 * Math.sin(Math.PI * t)]);
  if (name === 'smile') return along((t) => [t, 0.2 + 0.7 * Math.sin(Math.PI * t)]);
  if (name === 'wave') return along((t) => [t, 0.55 + 0.35 * Math.sin(Math.PI * 2 * t)]);
  if (name === 'circle') return along((t) => [0.5 - 0.48 * Math.sin(Math.PI * 2 * t), 0.5 + 0.48 * Math.cos(Math.PI * 2 * t)]);
  return undefined;
}
