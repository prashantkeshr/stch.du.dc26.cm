import { describe, expect, it } from 'vitest';
import { curvePreset, evaluate, flipObjects, sameAs, skewObject } from '../src/model/design';
import { createObj, textStyle } from '../src/model/factory';
import { shapeVertices } from '../src/model/geometry';
import { validateDoc } from '../src/model/validate';
import { createDoc } from '../src/model/factory';
import { toSvg } from '../src/export/svg';
import type { Obj, Page } from '../src/model/types';

const obj = (id: string, type: Obj['type'], x: number, extra: Partial<Obj> = {}) => ({ ...createObj(type, { x, y: 0, width: 100, height: 100 }), id, ...extra });
const page = (...list: Obj[]): Page => ({ id: 'p', name: 'P', background: null, objects: Object.fromEntries(list.map((o) => [o.id, o])), order: list.map((o) => o.id) });

describe('flip', () => {
  it('swaps places across the middle of the selection and mirrors what is drawn', () => {
    const p = page(obj('a', 'path', 0, { points: [[0, 0, 0.5], [1, 0.25, 0.5]], rotation: 30 }), obj('b', 'rect', 200, { corners: [1, 2, 3, 4] }));
    const out = flipObjects(p, ['a', 'b'], 'x').objects;
    expect([out.a.x, out.b.x]).toEqual([200, 0]);
    expect(out.a.points).toEqual([[1, 0, 0.5], [0, 0.25, 0.5]]);
    expect(out.a.rotation).toBe(330);
    expect(out.b.corners).toEqual([2, 1, 4, 3]);
  });
  it('turns a triangle upside down', () => {
    const t = obj('t', 'polygon', 0, { sides: 3 });
    const flipped = flipObjects(page(t), ['t'], 'y').objects.t;
    const top = Math.min(...shapeVertices(t).map((v) => v.y)), bottom = Math.max(...shapeVertices(flipped).map((v) => v.y));
    expect(bottom).toBeCloseTo(100 - top);
  });
});

describe('skew', () => {
  it('turns a box into a slanted outline', () => {
    const out = skewObject(obj('a', 'rect', 0), 45, 0)!;
    expect(out.type).toBe('vector');
    expect(out.width).toBeCloseTo(200);
    expect(out.height).toBeCloseTo(100);
  });
});

describe('select same', () => {
  it('finds objects with the same fill or type', () => {
    const p = page(obj('a', 'rect', 0, { fill: '#ff0000' }), obj('b', 'ellipse', 0, { fill: '#FF0000' }), obj('c', 'rect', 0, { fill: '#000000' }));
    expect(sameAs(p, 'a', 'colour')).toEqual(['a', 'b']);
    expect(sameAs(p, 'a', 'type')).toEqual(['a', 'c']);
  });
});

describe('sums in number boxes', () => {
  it('works out arithmetic and refuses anything else', () => {
    expect(evaluate('100/3+2*(4-1)')).toBeCloseTo(39.333, 2);
    expect(evaluate('-5 + 2.5')).toBe(-2.5);
    expect(evaluate('50%')).toBeNull();
    expect(evaluate('alert(1)')).toBeNull();
    expect(evaluate('1/0')).toBeNull();
    expect(evaluate('')).toBeNull();
  });
});

describe('curved text', () => {
  it('has presets that stay inside the box, and a straight choice', () => {
    expect(curvePreset('straight')).toBeUndefined();
    for (const k of ['arch', 'smile', 'wave', 'circle'] as const)
      expect(curvePreset(k)!.every(([u, v]) => u >= 0 && u <= 1 && v >= 0 && v <= 1), k).toBe(true);
  });
});

describe('new styling survives saving', () => {
  it('keeps valid values and drops bad ones', () => {
    const doc = createDoc();
    const shape = obj('a', 'rect', 0, {
      corners: [1, 2, 3, 4], innerShadow: true, fill2: '#00000033', stroke: { color: '#000000', width: 4, dash: 'solid', align: 'inside' }, stroke2: { color: '#ff0000', width: 3, dash: 'solid' },
      gradient: { type: 'conic', angle: 0, stops: [{ at: 0, color: '#000000' }, { at: 1, color: '#ffffff' }] },
    });
    const words = obj('t', 'text', 0, { text: textStyle({ content: 'ab', align: 'justify', valign: 'middle', outline: { color: '#ffffff', width: 2 }, glow: '#ff0000', runs: [{ from: 0, to: 1, scale: 2 }] }) });
    doc.pages[0] = { ...doc.pages[0], objects: { a: shape, t: words }, order: ['a', 't'] };
    const out = validateDoc(JSON.parse(JSON.stringify(doc))).pages[0].objects;
    expect(out.a).toMatchObject({ corners: [1, 2, 3, 4], innerShadow: true, fill2: '#00000033', stroke: { align: 'inside' }, stroke2: { color: '#ff0000' }, gradient: { type: 'conic' } });
    expect(out.t.text).toMatchObject({ align: 'justify', valign: 'middle', outline: { width: 2 }, glow: '#ff0000', runs: [{ scale: 2 }] });
  });
});

describe('SVG export of the new styling', () => {
  it('writes corners, both fills, the inside line, justify and the text outline', () => {
    const shape = obj('a', 'rect', 0, { fill: '#112233', fill2: '#44556677', corners: [10, 0, 20, 0], innerShadow: true, stroke: { color: '#ff0000', width: 4, dash: 'solid', align: 'inside' } });
    const words = obj('t', 'text', 0, { height: 300, text: textStyle({ content: 'one two three four five six', size: 20, valign: 'bottom', align: 'justify', outline: { color: '#00ff00', width: 2 } }) });
    const svg = toSvg(page(shape, words), { ids: ['a', 't'], background: null, box: { x: 0, y: 0, width: 400, height: 400 }, images: {}, measure: () => (s: string) => s.length * 10 });
    expect(svg).toContain('A10 10');
    expect(svg).toContain('fill="#44556677"');
    expect(svg).toContain('clip-path="url(#k-a)"');
    expect(svg).toContain('url(#i-a)');
    expect(svg).toContain('word-spacing');
    expect(svg).toContain('paint-order="stroke"');
  });
});
