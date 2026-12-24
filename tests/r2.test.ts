import { describe, expect, it } from 'vitest';
import { createDoc, createObj } from '../src/model/factory';
import { recognize, shapeFrom } from '../src/model/recognize';
import { strokeOutline } from '../src/model/stroke';
import { connectorEnds, reroute } from '../src/model/connect';
import { validateDoc } from '../src/model/validate';
import * as cmd from '../src/store/commands';
import type { Obj, Point } from '../src/model/types';

/** A hand-drawn-ish outline: points along the edges with a small deterministic wobble. */
function trace(corners: [number, number][], close = true, wobble = 2): Point[] {
  const list = close ? [...corners, corners[0]] : corners;
  const out: Point[] = [];
  for (let i = 1; i < list.length; i++)
    for (let k = 0; k < 20; k++) {
      const t = k / 20, n = out.length;
      out.push({ x: list[i - 1][0] + (list[i][0] - list[i - 1][0]) * t + Math.sin(n * 1.7) * wobble, y: list[i - 1][1] + (list[i][1] - list[i - 1][1]) * t + Math.cos(n * 2.3) * wobble });
    }
  out.push({ x: list[list.length - 1][0], y: list[list.length - 1][1] });
  return out;
}
const oval = (rx: number, ry: number) => Array.from({ length: 70 }, (_, i) => {
  const a = (i / 69) * Math.PI * 2;
  return { x: 200 + Math.cos(a) * rx + Math.sin(i * 1.3), y: 200 + Math.sin(a) * ry + Math.cos(i * 1.9) };
});

describe('shape recognition', () => {
  it('knows lines, circles and ellipses', () => {
    expect(recognize(trace([[0, 0], [300, 40]], false))?.kind).toBe('line');
    expect(recognize(oval(80, 80))?.kind).toBe('circle');
    expect(recognize(oval(140, 60))?.kind).toBe('ellipse');
  });
  it('knows rectangles (also tilted), triangles and diamonds', () => {
    expect(recognize(trace([[0, 0], [220, 0], [220, 120], [0, 120]]))?.kind).toBe('rect');
    const tilted = recognize(trace([[0, 0], [173, 100], [113, 204], [-60, 104]]));
    expect([tilted?.kind, Math.round((tilted?.rotation ?? 0) / 5) * 5]).toEqual(['rect', 30]);
    expect(recognize(trace([[100, 0], [200, 160], [0, 160]]))?.kind).toBe('triangle');
    expect(recognize(trace([[100, 0], [200, 70], [100, 140], [0, 70]]))?.kind).toBe('diamond');
  });
  it('knows a one-stroke arrow', () => {
    const r = recognize(trace([[0, 100], [240, 100], [200, 70], [240, 100], [200, 130]], false, 1));
    expect(r?.kind).toBe('arrow');
  });
  it('leaves scribbles and tiny marks alone', () => {
    expect(recognize(trace([[0, 0], [90, 80], [10, 90], [100, 5], [40, 120], [0, 30]], false))).toBeNull();
    expect(recognize([{ x: 0, y: 0 }, { x: 3, y: 2 }])).toBeNull();
  });
  it('turns a result into an editable object that keeps the ink colour', () => {
    const src = createObj('path', { id: 's', stroke: { color: '#ff0000', width: 5, dash: 'solid' } });
    const o = shapeFrom(recognize(trace([[100, 0], [200, 160], [0, 160]]))!, src);
    expect([o.id, o.type, o.stroke?.color, o.paths?.[0].nodes.length]).toEqual(['s', 'vector', '#ff0000', 3]);
  });
});

describe('brushes', () => {
  const line = [{ x: 0, y: 0, p: 0.2 }, { x: 50, y: 0, p: 0.2 }, { x: 100, y: 0, p: 0.9 }, { x: 150, y: 0, p: 0.9 }];
  const height = (pts: Point[], at: number) => {
    const ys = pts.filter((q) => Math.abs(q.x - at) < 1).map((q) => q.y);
    return Math.max(...ys) - Math.min(...ys);
  };
  it('widens a brush stroke with pressure', () => {
    const o = strokeOutline(line, 10, 'brush')!;
    expect(height(o, 100)).toBeGreaterThan(height(o, 50) * 1.5);
  });
  it('gives calligraphy a direction-dependent width', () => {
    const across = strokeOutline([{ x: 0, y: 0, p: 0.5 }, { x: 40, y: 40, p: 0.5 }], 10, 'calligraphy')!;
    const along = strokeOutline([{ x: 0, y: 0, p: 0.5 }, { x: 40, y: -40, p: 0.5 }], 10, 'calligraphy')!;
    const thick = (o: Point[], nx: number, ny: number) => { const d = o.map((q) => q.x * nx + q.y * ny); return Math.max(...d) - Math.min(...d); };
    expect(thick(across, Math.SQRT1_2, -Math.SQRT1_2)).toBeGreaterThan(thick(along, Math.SQRT1_2, Math.SQRT1_2) * 2);
  });
  it('leaves uniform brushes as plain lines', () => {
    expect(strokeOutline(line, 10, 'pen')).toBeNull();
  });
});

describe('attached connectors', () => {
  const box = (id: string, x: number, y: number) => createObj('rect', { id, x, y, width: 100, height: 60 });
  const link = (over = {}) => createObj('connector', { id: 'c', conn: { a: { id: 'a', side: 'auto', x: 0, y: 0 }, b: { id: 'b', side: 'auto', x: 0, y: 0 }, route: 'straight', startHead: 'none', endHead: 'arrow', ...over } });
  const scene = (...objs: Obj[]) => reroute(objs.reduce((p, o) => cmd.addObj(p, o), createDoc().pages[0]));

  it('joins the facing sides and follows a moved shape', () => {
    let page = scene(box('a', 0, 0), box('b', 300, 0), link());
    expect(connectorEnds(page.objects.c)).toEqual([{ x: 100, y: 30 }, { x: 300, y: 30 }]);
    page = reroute(cmd.move(page, ['b'], -300, 300));
    expect(connectorEnds(page.objects.c)).toEqual([{ x: 50, y: 60 }, { x: 50, y: 300 }]);
  });
  it('honours a chosen side and draws elbows with right angles only', () => {
    const page = scene(box('a', 0, 0), box('b', 300, 200), link({ route: 'elbow', a: { id: 'a', side: 'r', x: 0, y: 0 }, b: { id: 'b', side: 't', x: 0, y: 0 } }));
    const o = page.objects.c;
    const pts = o.points!.map(([u, v]) => ({ x: o.x + u * o.width, y: o.y + v * o.height }));
    expect(pts[0]).toEqual({ x: 100, y: 30 });
    expect(pts[pts.length - 1]).toEqual({ x: 350, y: 200 });
    for (let i = 1; i < pts.length; i++) expect(Math.min(Math.abs(pts[i].x - pts[i - 1].x), Math.abs(pts[i].y - pts[i - 1].y))).toBeLessThan(0.01);
  });
  it('keeps its place when a shape is deleted', () => {
    const page = reroute(cmd.remove(scene(box('a', 0, 0), box('b', 300, 0), link()), ['b']));
    expect(page.objects.c.conn!.b).toMatchObject({ x: 300, y: 30 });
    expect(page.objects.c.conn!.b.id).toBeUndefined();
  });
  it('rebinds copies to copies', () => {
    const page = scene(box('a', 0, 0), box('b', 300, 0), link());
    const d = cmd.duplicate(page, ['a', 'b', 'c']);
    const c = d.page.objects[d.ids[2]];
    expect([c.conn!.a.id, c.conn!.b.id]).toEqual([d.ids[0], d.ids[1]]);
  });
  it('returns the same page when nothing moved', () => {
    const page = scene(box('a', 0, 0), box('b', 300, 0), link());
    expect(reroute(page)).toBe(page);
  });
  it('survives a save round trip and rejects junk', () => {
    const doc = createDoc();
    doc.pages[0] = scene(box('a', 0, 0), box('b', 300, 0), link({ route: 'sideways', endHead: '<x>' }));
    const c = validateDoc(JSON.parse(JSON.stringify(doc))).pages[0].objects.c;
    expect([c.conn!.route, c.conn!.endHead, c.conn!.a.id]).toEqual(['straight', 'none', 'a']);
  });
});
