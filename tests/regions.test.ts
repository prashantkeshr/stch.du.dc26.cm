import { describe, expect, it } from 'vitest';
import { fillAt } from '../src/model/bucket';
import { createDoc, createObj } from '../src/model/factory';
import { joinNetwork, moveJoint, worldPaths, fromWorld } from '../src/model/path';
import { faces, regionShapes } from '../src/model/regions';
import { validateDoc } from '../src/model/validate';
import { toSvg } from '../src/export/svg';
import type { Obj, Page } from '../src/model/types';

const line = (x1: number, y1: number, x2: number, y2: number) =>
  createObj('line', { x: Math.min(x1, x2), y: Math.min(y1, y2), width: Math.abs(x2 - x1), height: Math.abs(y2 - y1), points: [[x2 >= x1 ? 0 : 1, y2 >= y1 ? 0 : 1, 0.5], [x2 >= x1 ? 1 : 0, y2 >= y1 ? 1 : 0, 0.5]] });
/** a square cut in two by a line down the middle */
const window_ = () => joinNetwork([line(0, 0, 200, 0), line(200, 0, 200, 100), line(200, 100, 0, 100), line(0, 100, 0, 0), line(100, 0, 100, 100)], 4)!;
const pageOf = (o: Obj): Page => ({ ...createDoc().pages[0], objects: { [o.id]: o }, order: [o.id] });

describe('areas enclosed by a network', () => {
  it('finds each area, even where a line ends partway along another or two lines cross', () => {
    const two = faces(window_());
    expect(two.map((f) => Math.round(f.area))).toEqual([10000, 10000]);
    const cross = joinNetwork([line(0, 0, 100, 100), line(100, 0, 0, 100), line(0, 0, 100, 0), line(0, 100, 100, 100)], 4)!;
    expect(faces(cross)).toHaveLength(2);
    expect(faces(line(0, 0, 10, 10))).toEqual([]);
  });
  it('the fill bucket colours one area only, and a second click clears it', () => {
    const o = window_();
    const once = fillAt(pageOf(o), { x: 50, y: 50 }, '#ff0000')!;
    const made = once.objects[o.id];
    expect(made.fill).toBeNull();
    expect(made.regions).toHaveLength(1);
    expect(regionShapes(made)[0].ring.every((p) => p.x <= 100.5)).toBe(true);
    const both = fillAt(once, { x: 150, y: 50 }, '#0000ff')!.objects[o.id];
    expect(regionShapes(both).map((r) => r.fill)).toEqual(['#ff0000', '#0000ff']);
    expect(fillAt(once, { x: 50, y: 50 }, '#ff0000')!.objects[o.id].regions).toBeUndefined();
    expect(fillAt(pageOf(o), { x: 500, y: 50 }, '#ff0000')).toBeNull();
  });
  it('the colour stays with its area when a shared point is dragged', () => {
    const o = window_();
    const made = fillAt(pageOf(o), { x: 150, y: 50 }, '#00ff00')!.objects[o.id];
    const paths = worldPaths(made);
    const top = paths.flatMap((p) => p.nodes).find((n) => Math.hypot(n.p.x - 100, n.p.y) < 1)!;
    moveJoint(paths, top.p, 80, 0);
    const moved = { ...made, ...fromWorld(paths) };
    const [shape] = regionShapes(moved);
    expect(shape.ring.some((p) => Math.abs(p.x - 180) < 1)).toBe(true);
    expect(shape.ring.every((p) => p.x >= 99)).toBe(true);
  });
  it('is saved, checked on the way in, and exported', () => {
    const o = window_();
    const page = fillAt(pageOf(o), { x: 50, y: 50 }, '#ff0000')!;
    const doc = createDoc();
    doc.pages[0] = page;
    const back = validateDoc(JSON.parse(JSON.stringify(doc))).pages[0].objects[o.id];
    expect(back.regions).toEqual(page.objects[o.id].regions);
    const bad = JSON.parse(JSON.stringify(doc));
    bad.pages[0].objects[o.id].regions = [{ edges: 'x', at: [0, 0], fill: 'url(javascript:1)' }, 7];
    expect(validateDoc(bad).pages[0].objects[o.id].regions).toBeUndefined();
    const svg = toSvg(page, { ids: [o.id], box: { x: 0, y: 0, width: 200, height: 100 }, background: null, images: {} } as never);
    expect(svg).toContain('fill="#ff0000"');
  });
});
