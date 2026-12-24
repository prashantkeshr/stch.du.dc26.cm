import { describe, expect, it } from 'vitest';
import { createDoc, createObj } from '../src/model/factory';
import { route, crosses } from '../src/model/router';
import { SHAPE_DEFS, shapePath } from '../src/model/shapes';
import { layered } from '../src/model/layout';
import { addMindNode, layoutMind, mindChildren } from '../src/model/mind';
import { LIBRARY, libraryObject } from '../src/model/library';
import { TEMPLATES } from '../src/dashboard/templates';
import { validateDoc } from '../src/model/validate';
import { intersects, objBounds } from '../src/model/geometry';
import { reroute } from '../src/model/connect';
import * as cmd from '../src/store/commands';
import type { Obj, Page } from '../src/model/types';

const nodes = (p: Page) => Object.values(p.objects).filter((o) => !o.conn);
const noOverlap = (list: Obj[]) => list.every((a, i) => list.slice(i + 1).every((b) => !intersects(objBounds(a), objBounds(b))));

describe('diagram shapes', () => {
  it('has a path inside its box for every shape', () => {
    for (const name of Object.keys(SHAPE_DEFS)) {
      const d = shapePath(name, 10, 20, 100, 60);
      expect(d.startsWith('M'), name).toBe(true);
      expect(d).not.toMatch(/NaN|undefined/);
    }
  });
  it('keeps every library item through a save round trip', () => {
    const items = LIBRARY.flatMap((g) => g.items);
    expect(items.length).toBeGreaterThan(20);
    const doc = createDoc();
    for (const item of items) doc.pages[0] = cmd.addObj(doc.pages[0], libraryObject(item, 0, 0));
    const back = validateDoc(JSON.parse(JSON.stringify(doc))).pages[0];
    expect(back.objects).toEqual(doc.pages[0].objects);
  });
});

describe('routing', () => {
  const a = { p: { x: 100, y: 30 }, dir: { x: 1, y: 0 } }, b = { p: { x: 500, y: 30 }, dir: { x: -1, y: 0 } };
  const wall = { x: 260, y: -60, width: 60, height: 180 };
  it('goes around a shape in the way, with right angles only', () => {
    const pts = route(a, b, [], [wall]);
    expect(crosses(pts, [wall])).toBe(false);
    expect(pts[0]).toEqual(a.p);
    expect(pts[pts.length - 1]).toEqual(b.p);
    for (let i = 1; i < pts.length; i++) expect(Math.min(Math.abs(pts[i].x - pts[i - 1].x), Math.abs(pts[i].y - pts[i - 1].y))).toBeLessThan(0.01);
  });
  it('stays straight when nothing is in the way', () => {
    expect(route(a, b, [], [])).toEqual([a.p, b.p]);
  });
});

describe('automatic layout', () => {
  const ids = ['a', 'b', 'c', 'd'];
  const box = (id: string) => createObj('rect', { id, x: 0, y: 0, width: 100, height: 50 });
  const edge = (a: string, b: string) => createObj('connector', { id: a + b, conn: { a: { id: a, x: 0, y: 0 }, b: { id: b, x: 0, y: 0 }, route: 'elbow', startHead: 'none', endHead: 'arrow' } });
  const page = () => [...ids.map(box), edge('a', 'b'), edge('a', 'c'), edge('b', 'd'), edge('c', 'd'), edge('d', 'a')].reduce((p, o) => cmd.addObj(p, o), createDoc().pages[0]);

  it('ranks by direction of the arrows, even with a loop', () => {
    const p = layered(page(), ids, 'down');
    const y = (i: string) => p.objects[i].y;
    expect(y('a')).toBeLessThan(y('b'));
    expect(y('b')).toBe(y('c'));
    expect(y('c')).toBeLessThan(y('d'));
    expect(noOverlap(nodes(p))).toBe(true);
  });
  it('can flow left to right', () => {
    const p = layered(page(), ids, 'right');
    expect(p.objects.a.x).toBeLessThan(p.objects.b.x);
    expect(p.objects.b.x).toBe(p.objects.c.x);
  });
});

describe('mind maps', () => {
  it('adds children and siblings and lays them out without overlaps', () => {
    let page = cmd.addObj(createDoc().pages[0], libraryObject(LIBRARY.flatMap((g) => g.items).find((i) => i.id === 'topic')!, 0, 0));
    const root = page.order[0];
    const add = (from: string, as: 'child' | 'sibling') => {
      const r = addMindNode(page, from, as);
      page = r.page;
      return r.id;
    };
    const one = add(root, 'child'), two = add(one, 'sibling');
    add(root, 'child');
    add(one, 'child');
    add(one, 'child');
    expect(mindChildren(page, root)).toContain(two);
    page = reroute(layoutMind(page, root));
    expect(noOverlap(nodes(page))).toBe(true);
    const cx = (i: string) => page.objects[i].x + page.objects[i].width / 2;
    expect(mindChildren(page, root).some((c) => cx(c) < cx(root))).toBe(true);
    expect(mindChildren(page, root).some((c) => cx(c) > cx(root))).toBe(true);
  });
});

describe('templates', () => {
  it('builds valid, attached diagrams', () => {
    const names = TEMPLATES.map((t) => t.title);
    for (const n of ['Decision flow', 'UML class diagram', 'Entity relationship', 'Network', 'Organisation chart', 'Mind map', 'Timeline', 'Sequence diagram'])
      expect(names).toContain(n);
    for (const t of TEMPLATES) {
      const doc = t.make();
      expect(validateDoc(JSON.parse(JSON.stringify(doc))).pages[0].order.length, t.title).toBe(doc.pages[0].order.length);
    }
    const flow = TEMPLATES.find((t) => t.title === 'Decision flow')!.make().pages[0];
    expect(Object.values(flow.objects).filter((o) => o.conn?.a.id && o.conn.b.id).length).toBeGreaterThan(2);
  });
});

describe('tidy attachment', () => {
  const box = (id: string, over: Partial<Obj> = {}) => createObj('rect', { id, x: 0, y: 0, width: 100, height: 50, ...over });
  const edge = (a: string, b: string) => createObj('connector', { id: a + b, conn: { a: { id: a, x: 0, y: 0 }, b: { id: b, x: 0, y: 0 }, route: 'elbow', startHead: 'none', endHead: 'arrow' } });

  it('runs laid-out arrows from the bottom of one rank to the top of the next', () => {
    const page = [box('a'), box('b'), box('c'), box('d'), edge('a', 'b'), edge('a', 'c'), edge('a', 'd')].reduce((p, o) => cmd.addObj(p, o), createDoc().pages[0]);
    const p = layered(page, ['a', 'b', 'c', 'd'], 'down');
    for (const id of ['ab', 'ac', 'ad']) expect([p.objects[id].conn!.a.side, p.objects[id].conn!.b.side]).toEqual(['b', 't']);
  });
  it('starts below the label of an icon shape instead of crossing it', () => {
    const fw = libraryObject(LIBRARY.flatMap((g) => g.items).find((i) => i.id === 'firewall')!, 0, 0);
    const page = reroute([fw, box('b', { y: 300 }), edge(fw.id, 'b')].reduce((p, o) => cmd.addObj(p, o), createDoc().pages[0]));
    expect(page.objects[fw.id + 'b'].conn!.a.y).toBeGreaterThan(fw.y + fw.height + 12);
  });
});
