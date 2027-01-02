import { describe, expect, it } from 'vitest';
import { createDoc, createObj, createPage } from '../src/model/factory';
import { frameList, tween } from '../src/model/animation';
import { validateDoc } from '../src/model/validate';

const withBox = (x: number, opacity: number) => {
  const o = createObj('rect', { x, y: 0, width: 10, height: 10, rotation: 0, opacity });
  const p = createPage('A');
  p.objects[o.id] = o;
  p.order = [o.id];
  return { p, id: o.id };
};

describe('animation', () => {
  it('fills the gap between two frames in even steps', () => {
    const { p, id } = withBox(0, 1);
    const q = { ...p, id: 'b', objects: { [id]: { ...p.objects[id], x: 90, opacity: 0.4, rotation: 0 } } };
    const mid = tween(p, q, 2);
    expect(mid.map((m) => m.objects[id].x)).toEqual([30, 60]);
    expect(mid[0].objects[id].opacity).toBeCloseTo(0.8);
    expect(new Set(mid.map((m) => m.id)).size).toBe(2);
    expect(mid[0].order).toEqual(p.order);
  });
  it('turns the short way round', () => {
    const { p, id } = withBox(0, 1);
    const from = { ...p, objects: { [id]: { ...p.objects[id], rotation: 350 } } };
    const to = { ...p, objects: { [id]: { ...p.objects[id], rotation: 10 } } };
    expect(tween(from, to, 1)[0].objects[id].rotation % 360).toBe(0);
  });
  it('holds each frame for as long as it asks, and keeps that when saved', () => {
    const a = createPage('A'), b = { ...createPage('B'), hold: 3 };
    expect(frameList([a, b])).toEqual([0, 1, 1, 1]);
    const doc = validateDoc(JSON.parse(JSON.stringify({ ...createDoc('x'), pages: [b], activePageId: b.id })));
    expect(doc.pages[0].hold).toBe(3);
  });
});
