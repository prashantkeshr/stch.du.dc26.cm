import type { Obj, Point, SubPath } from './types';

const n = (v: number) => +v.toFixed(2);

/** World position (before rotation) of a normalised point inside an object's box. */
export const at = (o: Obj, u: number, v: number): Point => ({ x: o.x + u * o.width, y: o.y + v * o.height });

/** SVG path data for editable vector outlines; the canvas and the SVG exporter both use it. */
export function vectorPath(o: Obj): string {
  return (o.paths ?? []).map((path: SubPath) => {
    const { nodes, closed } = path;
    if (!nodes.length) return '';
    const P = (p: [number, number]) => { const q = at(o, p[0], p[1]); return `${n(q.x)} ${n(q.y)}`; };
    let d = `M${P([nodes[0].u, nodes[0].v])}`;
    const count = closed ? nodes.length : nodes.length - 1;
    for (let i = 0; i < count; i++) {
      const a = nodes[i], b = nodes[(i + 1) % nodes.length];
      const end: [number, number] = [b.u, b.v];
      d += a.out || b.in ? `C${P(a.out ?? [a.u, a.v])} ${P(b.in ?? end)} ${P(end)}` : `L${P(end)}`;
    }
    return closed ? `${d}Z` : d;
  }).join('');
}
