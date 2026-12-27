import { describe, expect, it } from 'vitest';
import { addCut, cutArea, cutPath, isCutAway, restore } from '../src/model/cuts';
import { createObj, createDoc } from '../src/model/factory';
import { flipObjects } from '../src/model/design';
import { hitTest } from '../src/model/tree';
import { validateDoc } from '../src/model/validate';
import { toSvg } from '../src/export/svg';

const box = (p = {}) => createObj('rect', { x: 100, y: 100, width: 200, height: 100, ...p });
const square = [{ x: 100, y: 100 }, { x: 200, y: 100 }, { x: 200, y: 200 }, { x: 100, y: 200 }];
const page = (o: ReturnType<typeof box>) => ({ ...createDoc().pages[0], objects: { [o.id]: o }, order: [o.id] });

describe('erasing part of anything', () => {
  it('a rubbed spot is gone and the rest stays', () => {
    const o = addCut(box(), [{ x: 120, y: 120 }, { x: 160, y: 120 }], { radius: 10 })!;
    expect(isCutAway(o, { x: 140, y: 125 })).toBe(true);
    expect(isCutAway(o, { x: 140, y: 160 })).toBe(false);
  });
  it('a lassoed area can be erased, or be all that is kept', () => {
    expect(isCutAway(addCut(box(), square)!, { x: 150, y: 150 })).toBe(true);
    const kept = addCut(box(), square, { keep: true })!;
    expect(isCutAway(kept, { x: 150, y: 150 })).toBe(false);
    expect(isCutAway(kept, { x: 250, y: 150 })).toBe(true);
  });
  it('moves, grows and turns with the object', () => {
    const o = addCut(box(), square)!;
    expect(isCutAway({ ...o, x: 500, width: 400 }, { x: 600, y: 150 })).toBe(true);
    const turned = addCut(box({ rotation: 180 }), square)!;
    expect(isCutAway(turned, { x: 150, y: 150 })).toBe(true);
    expect(cutPath(o, o.cuts![0])[2]).toEqual({ x: 200, y: 200 });
  });
  it('ignores an erase that misses the object', () => {
    expect(addCut(box(), [{ x: 900, y: 900 }], { radius: 5 })).toBeNull();
  });
  it('lets a click pass through a hole, and can be put back', () => {
    const o = addCut(box(), square)!;
    expect(hitTest(page(o), { x: 150, y: 150 }, 2)).toBeNull();
    expect(hitTest(page(o), { x: 250, y: 150 }, 2)).toBe(o.id);
    expect(restore(o).cuts).toBeUndefined();
  });
  it('flips with the object, survives saving and shows in SVG', () => {
    const o = addCut(box(), square)!;
    const flipped = flipObjects(page(o), [o.id], 'x').objects[o.id];
    expect(isCutAway(flipped, { x: 250, y: 150 })).toBe(true);
    const doc = createDoc();
    doc.pages[0] = page(o);
    expect(validateDoc(JSON.parse(JSON.stringify(doc))).pages[0].objects[o.id].cuts).toEqual(o.cuts);
    const svg = toSvg(page(o), { ids: [o.id], box: { x: 100, y: 100, width: 200, height: 100 }, background: null, images: {} } as never);
    expect(svg).toContain('<mask');
  });
});

describe('the cut tool', () => {
  it('erases, keeps or lifts out the outlined part', () => {
    const o = box();
    const lifted = cutArea(page(o), [o.id], square, 'lift');
    expect(lifted.made).toHaveLength(1);
    const [from, piece] = [lifted.page.objects[o.id], lifted.page.objects[lifted.made[0]]];
    expect(lifted.page.order).toEqual([o.id, piece.id]);
    expect(isCutAway(from, { x: 150, y: 150 })).toBe(true);
    expect(isCutAway(piece, { x: 150 + piece.x - o.x, y: 150 + piece.y - o.y })).toBe(false);
    expect(isCutAway(piece, { x: 250 + piece.x - o.x, y: 150 + piece.y - o.y })).toBe(true);
    expect(isCutAway(cutArea(page(o), [o.id], square, 'keep').page.objects[o.id], { x: 250, y: 150 })).toBe(true);
    expect(cutArea(page(o), [o.id], square, 'erase').made).toEqual([]);
  });
  it('leaves locked things and frames alone', () => {
    for (const o of [box({ locked: true }), createObj('frame', { x: 100, y: 100, width: 200, height: 100 })])
      expect(cutArea(page(o), [o.id], square, 'erase').page.objects[o.id].cuts).toBeUndefined();
  });
});
