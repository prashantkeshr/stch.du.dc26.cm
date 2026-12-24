import { describe, expect, it } from 'vitest';
import { createDoc, createObj, createPage, textStyle } from '../src/model/factory';
import { eraseStroke } from '../src/model/erase';
import { recognize, shapeFrom } from '../src/model/recognize';
import { reroute } from '../src/model/connect';
import { pathPoints } from '../src/model/geometry';
import { radial, tree } from '../src/model/layout';
import { glyphsAlong, textOnPath } from '../src/model/textpath';
import { createComponent, instantiate, syncDoc } from '../src/model/components';
import { validateDoc } from '../src/model/validate';
import { toSvg } from '../src/export/svg';
import * as cmd from '../src/store/commands';
import type { Obj, Page } from '../src/model/types';

const add = (...objs: Obj[]) => objs.reduce((p, o) => cmd.addObj(p, o), createPage());
const svg = (page: Page) => toSvg(page, { box: { x: 0, y: 0, width: 400, height: 400 }, ids: page.order, background: null, images: {}, measure: () => (s) => s.length * 10 });

describe('partial eraser', () => {
  const stroke = createObj('path', { id: 'p', x: 0, y: 0, width: 100, height: 0, points: [[0, 0, 0.5], [1, 0, 0.5]] });
  it('cuts a stroke in two where it was rubbed', () => {
    const pieces = eraseStroke(stroke, { x: 50, y: 0 }, 10)!;
    expect(pieces.length).toBe(2);
    expect(pieces.map((o) => [Math.round(o.x), Math.round(o.x + o.width)])).toEqual([[0, 40], [60, 100]]);
    expect(pieces.every((o) => o.id !== 'p' && o.stroke === stroke.stroke)).toBe(true);
  });
  it('leaves a missed stroke alone', () => expect(eraseStroke(stroke, { x: 50, y: 40 }, 10)).toBeNull());
});

describe('polygon recognition', () => {
  const drawn = (n: number) => {
    const corner = (i: number) => ({ x: 200 + 90 * Math.cos(-Math.PI / 2 + (i * 2 * Math.PI) / n), y: 200 + 90 * Math.sin(-Math.PI / 2 + (i * 2 * Math.PI) / n) });
    return Array.from({ length: n }, (_, i) => Array.from({ length: 14 }, (_, k) => {
      const a = corner(i), b = corner(i + 1);
      return { x: a.x + ((b.x - a.x) * k) / 14, y: a.y + ((b.y - a.y) * k) / 14 };
    })).flat().concat(corner(0));
  };
  it.each([[5, 'pentagon'], [6, 'hexagon']])('recognises a %i-sided drawing', (n, kind) => {
    const r = recognize(drawn(n))!;
    expect(r.kind).toBe(kind);
    expect(shapeFrom(r, createObj('path')).sides).toBe(n);
  });
});

describe('bent connectors', () => {
  const page = () => add(
    createObj('rect', { id: 'a', x: 0, y: 0, width: 40, height: 40 }),
    createObj('rect', { id: 'b', x: 200, y: 0, width: 40, height: 40 }),
    createObj('connector', { id: 'c', conn: { a: { x: 0, y: 0, id: 'a' }, b: { x: 0, y: 0, id: 'b' }, route: 'elbow', startHead: 'none', endHead: 'arrow', via: { dx: 0, dy: 100 } } }),
  );
  it.each(['straight', 'elbow', 'curved'] as const)('passes through the bend when %s', (route) => {
    const p = page();
    p.objects.c = { ...p.objects.c, conn: { ...p.objects.c.conn!, route } };
    const pts = pathPoints(reroute(p).objects.c);
    expect(Math.max(...pts.map((q) => q.y))).toBeGreaterThan(110);
  });
  it('survives validation', () => {
    const doc = createDoc();
    doc.pages[0] = page();
    expect(validateDoc(JSON.parse(JSON.stringify(doc))).pages[0].objects.c.conn!.via).toEqual({ dx: 0, dy: 100 });
  });
});

describe('tree and radial layout', () => {
  const link = (a: string, b: string) => createObj('connector', { id: a + b, conn: { a: { x: 0, y: 0, id: a }, b: { x: 0, y: 0, id: b }, route: 'straight', startHead: 'none', endHead: 'arrow' } });
  const page = () => add(...['r', 'a', 'b', 'c'].map((id, i) => createObj('rect', { id, x: i * 7, y: i * 5, width: 40, height: 20 })), link('r', 'a'), link('r', 'b'), link('a', 'c'));
  it('centres a parent over its children and keeps levels apart', () => {
    const o = tree(page(), ['r', 'a', 'b', 'c'], 'down').objects;
    expect(o.r.x + 20).toBeCloseTo((o.a.x + o.b.x + 40) / 2);
    expect(o.a.y).toBe(o.b.y);
    expect(o.c.x).toBe(o.a.x);
    expect(o.c.y).toBeGreaterThan(o.a.y);
  });
  it('puts children on rings around the root', () => {
    const o = radial(page(), ['r', 'a', 'b', 'c']).objects;
    const d = (id: string) => Math.hypot(o[id].x - o.r.x, o[id].y - o.r.y);
    expect(d('a')).toBeCloseTo(d('b'), 0);
    expect(d('c')).toBeGreaterThan(d('a') * 1.5);
  });
});

describe('blur, blending and masks', () => {
  it('writes them to SVG and keeps them through validation', () => {
    const page = add(createObj('rect', { id: 'm', blur: 4, blend: 'multiply' }), createObj('ellipse', { id: 'k' }), createObj('rect', { id: 'r' }));
    const grouped = cmd.group(page, ['k', 'r']);
    const masked = cmd.patch(grouped.page, [grouped.id!], () => ({ mask: true }));
    const out = svg(masked);
    expect(out).toContain('feGaussianBlur');
    expect(out).toContain('mix-blend-mode:multiply');
    expect(out).toContain('clipPath');
    const doc = createDoc();
    doc.pages[0] = masked;
    const back = validateDoc(JSON.parse(JSON.stringify(doc))).pages[0].objects;
    expect([back.m.blur, back.m.blend, back[grouped.id!].mask]).toEqual([4, 'multiply', true]);
  });
});

describe('text on a path', () => {
  it('walks glyphs along the line, turned to match it', () => {
    const g = glyphsAlong([{ x: 0, y: 0 }, { x: 20, y: 0 }, { x: 20, y: 100 }], [10, 10, 10]);
    expect(g.map((q) => [q.x, q.y, Math.round((q.angle * 180) / Math.PI)])).toEqual([[5, 0, 0], [15, 0, 0], [20, 5, 90]]);
  });
  it('moves a text object onto a shape outline', () => {
    const page = add(createObj('text', { id: 't', text: textStyle({ content: 'abc' }) }), createObj('line', { id: 'l', x: 50, y: 60, width: 200, height: 0, points: [[0, 0], [1, 0]] }));
    const next = textOnPath(page, 't', 'l')!;
    expect([next.objects.t.x, next.objects.t.y, next.objects.t.width, !!next.objects.l]).toEqual([50, 60, 200, false]);
    expect(svg(next).match(/<text /g)!.length).toBe(3);
  });
});

describe('components across pages', () => {
  it('updates a copy on another page when the main component changes', () => {
    const doc = createDoc();
    const made = createComponent(add(createObj('rect', { id: 'r', fill: '#000000' })), ['r'])!;
    const copy = instantiate(createPage('Two'), made.id, { x: 10, y: 10 }, made.page)!;
    doc.pages = [cmd.patch(made.page, ['r'], () => ({ fill: '#ff0000' })), copy.page];
    const child = Object.values(syncDoc(doc).pages[1].objects).find((o) => o.sourceId === 'r')!;
    expect(child.fill).toBe('#ff0000');
    expect(validateDoc(JSON.parse(JSON.stringify(doc))).pages[1].objects[copy.id].instanceOf).toBe(made.id);
  });
});
