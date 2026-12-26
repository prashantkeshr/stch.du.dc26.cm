import { describe, expect, it } from 'vitest';
import { joinNetwork, moveJoint, worldPaths } from '../src/model/path';
import { createObj } from '../src/model/factory';
import { cleanPack, t } from '../src/model/packs';

const line = (x1: number, y1: number, x2: number, y2: number) =>
  createObj('line', { x: Math.min(x1, x2), y: Math.min(y1, y2), width: Math.abs(x2 - x1), height: Math.abs(y2 - y1), points: [[x2 >= x1 ? 0 : 1, y2 >= y1 ? 0 : 1, 0.5], [x2 >= x1 ? 1 : 0, y2 >= y1 ? 1 : 0, 0.5]] });

describe('joined points', () => {
  it('joins lines whose ends nearly touch, and moving the joint moves them all', () => {
    const made = joinNetwork([line(0, 0, 100, 0), line(103, 2, 100, 100), line(99, 0, 200, 50)], 8)!;
    const paths = worldPaths(made);
    expect(paths).toHaveLength(3);
    const joint = paths[0].nodes[1].p;
    expect(paths[1].nodes[0].p).toEqual(joint);
    expect(paths[2].nodes[0].p).toEqual(joint);
    moveJoint(paths, joint, 0, 10);
    expect([paths[0].nodes[1].p.y, paths[1].nodes[0].p.y, paths[2].nodes[0].p.y]).toEqual([joint.y, joint.y, joint.y].map(() => paths[0].nodes[1].p.y));
    expect(paths[0].nodes[0].p.y).toBeCloseTo(0, 0);
  });
});

describe('add-on packs and words', () => {
  it('keeps only data it understands from a pack', () => {
    const pack = cleanPack({ app: 'dhurta-sketch-pack', brushes: [{ name: 'B', size: 9, hardness: 5, opacity: 50, tip: 'spray', run: 'alert(1)' }, { name: 1 }], colours: ['#ff0000', 'url(x)'], actions: [null] })!;
    expect(pack.brushes).toEqual([{ name: 'B', size: 9, hardness: 5, opacity: 50, tip: 'spray' }]);
    expect(pack.colours).toEqual(['#ff0000']);
    expect(pack.actions).toEqual([]);
    expect(cleanPack({ app: 'other' })).toBeNull();
  });
  it('translates known words and leaves the rest', () => {
    expect(t('Undo', 'hi')).toBe('पूर्ववत करें');
    expect(t('Undo', 'en')).toBe('Undo');
    expect(t('Something new', 'hi')).toBe('Something new');
  });
});
