import { describe, expect, it } from 'vitest';
import { createDoc, createObj, textStyle } from '../src/model/factory';
import { deleteNode, fromWorld, insertNode, toPath, toggleSmooth, worldPaths } from '../src/model/path';
import { booleanOp } from '../src/model/boolean';
import { createComponent, detach, instantiate, syncComponents } from '../src/model/components';
import { gradientLine } from '../src/model/gradient';
import { hitObj } from '../src/model/geometry';
import { validateDoc } from '../src/model/validate';
import * as cmd from '../src/store/commands';
import type { Obj, Page } from '../src/model/types';

const page = (...objs: Obj[]) => objs.reduce((p, o) => cmd.addObj(p, o), createDoc().pages[0]);
const rect = (id: string, x: number, y: number, w = 100, h = 100, over: Partial<Obj> = {}) => createObj('rect', { id, x, y, width: w, height: h, ...over });
const box = (o: Obj) => [o.x, o.y, o.width, o.height].map(Math.round);

describe('editable paths', () => {
  const square = fromWorld([{ closed: true, nodes: [{ p: { x: 10, y: 10 } }, { p: { x: 110, y: 10 } }, { p: { x: 110, y: 110 } }, { p: { x: 10, y: 110 } }] }]);
  const v = createObj('vector', square);

  it('stores nodes relative to the box', () => {
    expect(box(v)).toEqual([10, 10, 100, 100]);
    expect(v.paths![0].nodes[2]).toEqual({ u: 1, v: 1 });
  });
  it('measures curves, not just their end points', () => {
    const arc = fromWorld([{ closed: false, nodes: [{ p: { x: 0, y: 0 }, out: { x: 0, y: -100 } }, { p: { x: 100, y: 0 }, in: { x: 100, y: -100 } }] }]);
    expect(arc.y).toBeCloseTo(-75, 0);
    expect(arc.height).toBeCloseTo(75, 0);
  });
  it('adds a node without changing the outline, and removes it again', () => {
    const w = worldPaths(v);
    const more = insertNode(w, 0, 0, 0.5);
    expect(more[0].nodes[1].p).toEqual({ x: 60, y: 10 });
    expect(deleteNode(more, 0, 1)).toEqual(w);
  });
  it('switches a corner to a smooth point and back', () => {
    const smooth = toggleSmooth(worldPaths(v), 0, 1);
    expect(smooth[0].nodes[1].in).toBeDefined();
    expect(toggleSmooth(smooth, 0, 1)[0].nodes[1]).toEqual({ p: { x: 110, y: 10 } });
  });
  it('converts shapes, baking in their rotation', () => {
    for (const o of [rect('r', 0, 0), createObj('ellipse'), createObj('polygon'), createObj('star'), rect('round', 0, 0, 100, 60, { radius: 10 })]) {
      const p = toPath(o)!;
      expect([p.type, p.id, p.paths![0].closed], o.type).toEqual(['vector', o.id, true]);
      expect(box(p)).toEqual(box(o));
    }
    expect(box(toPath(rect('r', 0, 0, 100, 40, { rotation: 90 }))!)).toEqual([30, -30, 40, 100]);
    expect(toPath(createObj('text'))).toBeNull();
    // A frame holds other objects; turning it into a path would strand them.
    expect(toPath(createObj('frame'))).toBeNull();
  });
  it('is hit on its outline and fill, not the whole box', () => {
    const tri = createObj('vector', fromWorld([{ closed: true, nodes: [{ p: { x: 0, y: 100 } }, { p: { x: 100, y: 100 } }, { p: { x: 100, y: 0 } }] }]));
    expect(hitObj(tri, { x: 70, y: 70 }, 2)).toBe(true);
    expect(hitObj(tri, { x: 15, y: 15 }, 2)).toBe(false);
  });
});

describe('boolean operations', () => {
  const scene = () => page(rect('a', 0, 0, 100, 100, { fill: '#ff0000' }), rect('b', 50, 50));
  const run = async (op: 'unite' | 'subtract' | 'intersect' | 'exclude') => {
    const r = await booleanOp(scene(), ['a', 'b'], op);
    return { page: r!.page, o: r!.page.objects[r!.id] };
  };
  it('replaces the shapes with one editable path in the style of the lower one', async () => {
    const { page: p, o } = await run('unite');
    expect(p.order).toEqual([o.id]);
    expect([o.type, o.fill, box(o)]).toEqual(['vector', '#ff0000', [0, 0, 150, 150]]);
    expect(o.paths![0].nodes.length).toBe(8);
  });
  it('subtracts, intersects and excludes', async () => {
    expect((await run('subtract')).o.paths![0].nodes.length).toBe(6);
    expect(box((await run('intersect')).o)).toEqual([50, 50, 50, 50]);
    const x = (await run('exclude')).o;
    expect([hitObj(x, { x: 75, y: 75 }, 1), hitObj(x, { x: 25, y: 25 }, 1)]).toEqual([false, true]);
  });
  it('keeps curves as curves', async () => {
    const r = await booleanOp(page(createObj('ellipse', { id: 'a' }), rect('b', 50, 0)), ['a', 'b'], 'unite');
    expect(r!.page.objects[r!.id].paths![0].nodes.some((n) => n.in || n.out)).toBe(true);
  });
  it('declines objects without an area', async () => {
    expect(await booleanOp(page(rect('a', 0, 0), createObj('text', { id: 't' })), ['a', 't'], 'unite')).toBeNull();
  });
});

describe('components', () => {
  const base = () => {
    const made = createComponent(page(rect('bg', 0, 0, 120, 40, { fill: '#111111' }), rect('dot', 10, 10, 20, 20, { text: textStyle({ content: 'OK' }) })), ['bg', 'dot'])!;
    const copy = instantiate(made.page, made.id, { x: 300, y: 100 })!;
    return { master: made.id, inst: copy.id, page: copy.page };
  };
  const part = (p: Page, root: string, source: string) => p.objects[p.objects[root].children!.find((c) => p.objects[c].sourceId === source)!];

  it('places a linked copy', () => {
    const { page: p, master, inst } = base();
    expect([p.objects[master].component, p.objects[inst].instanceOf]).toEqual([true, master]);
    expect(box(part(p, inst, 'bg'))).toEqual([300, 100, 120, 40]);
  });
  it('follows changes to the main component but keeps local overrides', () => {
    let { page: p, inst } = base();
    p = cmd.patch(p, [part(p, inst, 'bg').id], () => ({ fill: '#00ff00' }));
    p = cmd.patch(p, ['bg', 'dot'], () => ({ fill: '#999999', radius: 6 }));
    p = syncComponents(p);
    expect([part(p, inst, 'bg').fill, part(p, inst, 'bg').radius, part(p, inst, 'dot').fill]).toEqual(['#00ff00', 6, '#999999']);
  });
  it('moves without snapping back, and mirrors added and removed parts', () => {
    let { page: p, inst, master } = base();
    p = syncComponents(cmd.move(p, [inst], 40, 0));
    expect(part(p, inst, 'bg').x).toBe(340);
    p = syncComponents(cmd.addObj(p, rect('new', 60, 10, 20, 20), master));
    expect(box(part(p, inst, 'new'))).toEqual([400, 110, 20, 20]);
    p = syncComponents(cmd.remove(p, ['dot']));
    expect(p.objects[inst].children!.length).toBe(2);
    expect(syncComponents(p)).toBe(p);
  });
  it('can be detached and survives a save round trip', () => {
    const { page: p, inst } = base();
    const doc = createDoc();
    doc.pages[0] = p;
    expect(validateDoc(JSON.parse(JSON.stringify(doc))).pages[0].objects).toEqual(p.objects);
    const free = detach(p, inst);
    expect([free.objects[inst].instanceOf, part(p, inst, 'bg').sourceId]).toEqual([undefined, 'bg']);
    expect(free.objects[free.objects[inst].children![0]].sourceId).toBeUndefined();
  });
});

describe('gradients', () => {
  it('spans the box at any angle', () => {
    const o = rect('r', 0, 0, 100, 50);
    expect(gradientLine(o, 0).map((p) => [Math.round(p.x) + 0, Math.round(p.y) + 0])).toEqual([[0, 25], [100, 25]]);
    expect(gradientLine(o, 90).map((p) => [Math.round(p.x) + 0, Math.round(p.y) + 0])).toEqual([[50, 0], [50, 50]]);
  });
  it('is validated on load', () => {
    const doc = createDoc();
    doc.pages[0] = page(rect('r', 0, 0, 10, 10, { gradient: { type: 'spiral' as never, angle: 45, stops: [{ at: 2, color: 'url(x)' }, { at: 0, color: '#fff' }] } }));
    const g = validateDoc(JSON.parse(JSON.stringify(doc))).pages[0].objects.r.gradient!;
    expect(g.type).toBe('linear');
    expect(g.stops.every((s) => s.at >= 0 && s.at <= 1 && s.color.startsWith('#'))).toBe(true);
    expect(g.stops.length).toBeGreaterThanOrEqual(2);
  });
});
