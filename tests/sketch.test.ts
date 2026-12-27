import { describe, expect, it } from 'vitest';
import { clipBase, clipToBelow, snapPerspective, wrapCopies } from '../src/model/sketch';
import { createDoc, createObj } from '../src/model/factory';
import { duplicate, move } from '../src/store/commands';
import { validateDoc } from '../src/model/validate';
import { toSvg } from '../src/export/svg';

const rect = (p = {}) => createObj('rect', { width: 100, height: 100, ...p });
const pageOf = (...list: ReturnType<typeof rect>[]) => ({ ...createDoc().pages[0], objects: Object.fromEntries(list.map((o) => [o.id, o])), order: list.map((o) => o.id) });

describe('painting inside a shape', () => {
  const base = rect(), paint = rect({ clipTo: base.id });
  const page = pageOf(base, paint);
  it('finds what an object is clipped to', () => {
    expect(clipBase(page, paint)?.id).toBe(base.id);
    expect(clipBase(pageOf(paint), paint)).toBeNull();
    expect(clipBase(page, rect({ clipTo: 'nothing' }))).toBeNull();
  });
  it('clips to the one below, joining an existing clip, and undoes itself', () => {
    const top = rect();
    const p = pageOf(base, paint, top);
    expect(clipToBelow(p, top.id).objects[top.id].clipTo).toBe(base.id);
    expect(clipToBelow(p, paint.id).objects[paint.id].clipTo).toBeUndefined();
    expect(clipToBelow(p, base.id)).toBe(p);
  });
  it('moves with its base and is copied with it', () => {
    expect(move(page, [base.id], 10, 0).objects[paint.id].x).toBe(10);
    const made = duplicate(page, [base.id, paint.id], 24);
    expect(made.page.objects[made.ids[1]].clipTo).toBe(made.ids[0]);
  });
  it('survives saving and is masked in SVG', () => {
    const doc = createDoc();
    doc.pages[0] = page;
    expect(validateDoc(JSON.parse(JSON.stringify(doc))).pages[0].objects[paint.id].clipTo).toBe(base.id);
    const svg = toSvg(page, { ids: page.order, box: { x: 0, y: 0, width: 100, height: 100 }, background: null, images: {} } as never);
    expect(svg).toContain('mask-type:alpha');
  });
});

describe('seamless drawing', () => {
  const frame = createObj('frame', { x: 0, y: 0, width: 100, height: 100 });
  it('brings what runs off one edge back on the opposite one', () => {
    const copies = wrapCopies(rect({ x: 90, y: 40, width: 20, height: 10 }), frame);
    expect(copies.map((c) => [c.x, c.y])).toEqual([[-10, 40]]);
    expect(wrapCopies(rect({ x: 90, y: 95, width: 20, height: 10 }), frame)).toHaveLength(3);
    expect(wrapCopies(rect({ x: 20, y: 20, width: 20, height: 10 }), frame)).toEqual([]);
  });
});

describe('perspective guides', () => {
  const vps = [{ x: 1000, y: 0 }, { x: -1000, y: 0 }];
  it('holds a line to the nearest vanishing direction', () => {
    const toward = snapPerspective({ x: 0, y: 500 }, { x: 100, y: 460 }, vps.slice(0, 1));
    expect((toward.y - 500) / toward.x).toBeCloseTo(-0.5, 5);
  });
  it('keeps uprights upright with one or two points, and level lines level with one', () => {
    expect(snapPerspective({ x: 0, y: 500 }, { x: 3, y: 300 }, vps).x).toBeCloseTo(0, 5);
    expect(snapPerspective({ x: 0, y: 500 }, { x: 300, y: 505 }, [{ x: 0, y: -900 }]).y).toBeCloseTo(500, 5);
  });
});
