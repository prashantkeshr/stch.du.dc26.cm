import { describe, expect, it } from 'vitest';
import { createObj, createPage, textStyle } from '../src/model/factory';
import { arcPoints, offsetRing, ruled, strokeRing } from '../src/model/offset';
import { calendar, code128, ganttObjects, mathText, mockup, qrModules, CODE128 } from '../src/model/inserts';
import { applyMaster, findCount, replaceAll, stampFooter } from '../src/model/textops';
import { frameAt, timeline } from '../src/model/replay';
import { nibPath } from '../src/model/nib';
import { SHAPE_DEFS } from '../src/model/shapes';
import * as cmd from '../src/store/commands';

const square = [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 }];
const size = (pts: { x: number; y: number }[]) => [Math.max(...pts.map((p) => p.x)) - Math.min(...pts.map((p) => p.x)), Math.max(...pts.map((p) => p.y)) - Math.min(...pts.map((p) => p.y))];
const text = (content: string, x = 0) => createObj('text', { x, text: textStyle({ content }) });

describe('geometry tools', () => {
  it('offsets a ring outwards whichever way it was drawn', () => {
    expect(size(offsetRing(square, 2))).toEqual([14, 14]);
    expect(size(offsetRing([...square].reverse(), 2))).toEqual([14, 14]);
    expect(size(offsetRing(square, -2))).toEqual([6, 6]);
  });
  it('turns a stroke into an outline, draws arcs and snaps to a ruler', () => {
    expect(size(strokeRing([{ x: 0, y: 0 }, { x: 10, y: 0 }], 4))).toEqual([10, 4]);
    const arc = arcPoints(0, 0, 10, 0, 90);
    expect([Math.round(arc[0].x), Math.round(arc[arc.length - 1].y)]).toEqual([10, 10]);
    const ruler = createObj('rect', { x: 0, y: 100, width: 200, height: 40, shape: 'ruler' });
    expect(ruled({ x: 50, y: 95 }, [ruler])).toEqual({ x: 50, y: 100 });
    expect(ruled({ x: 50, y: 20 }, [ruler])).toEqual({ x: 50, y: 20 });
  });
  it('has the new shapes', () => {
    for (const s of ['speech', 'thought', 'callout', 'heart', 'spiral', 'lightning', 'ruler', 'protractor']) expect(SHAPE_DEFS[s].d(0, 0, 100, 80)).toMatch(/^M/);
  });
});

describe('text across the board', () => {
  it('finds and replaces in every text, keeping the case option', () => {
    let page = cmd.addObj(createPage(), text('Cat and cat'));
    page = cmd.addObj(page, text('dog'));
    expect(findCount([page], 'cat', false)).toBe(2);
    expect(findCount([page], 'cat', true)).toBe(1);
    const next = replaceAll(page, 'cat', 'fox', false);
    expect(next.objects[next.order[0]].text!.content).toBe('fox and fox');
    expect(next.objects[next.order[1]]).toBe(page.objects[page.order[1]]);
  });
  it('numbers every frame and repeats master objects, without piling up', () => {
    let page = createPage();
    for (const x of [500, 0]) page = cmd.addObj(page, createObj('frame', { x, width: 400, height: 300, children: [] }));
    page = stampFooter(stampFooter(page, 'Acme', true), 'Acme', true);
    const feet = Object.values(page.objects).filter((o) => o.meta?.footer);
    expect(feet.map((o) => o.text!.content).sort()).toEqual(['Acme   1', 'Acme   2']);
    expect(feet.find((o) => o.text!.content.endsWith('1'))!.x).toBeLessThan(400);
    const logo = createObj('rect', { x: 10, y: 10, width: 20, height: 20 });
    page = cmd.addObj(page, logo, page.order[1]);
    page = applyMaster(applyMaster(page, [logo.id]), [logo.id]);
    expect(Object.values(page.objects).filter((o) => o.meta?.master).map((o) => o.x)).toEqual([510]);
  });
});

describe('things to insert', () => {
  it('encodes QR and Code 128', () => {
    expect(qrModules('hello').length).toBe(21);
    expect(new Set(CODE128).size).toBe(107);
    expect(CODE128.map((p) => [...p].reduce((n, c) => n + Number(c), 0)).every((n, i) => n === (i === 106 ? 13 : 11))).toBe(true);
    expect(code128('A').reduce((n, w) => n + w, 0)).toBe(11 * 3 + 13);
    expect(() => code128('é')).toThrow();
  });
  it('writes maths as text', () => {
    expect(mathText('x^2 + a_1 \\le \\pi')).toBe('x² + a₁ ≤ π');
    expect(mathText('\\frac{a+1}{b} = \\sqrt{x}')).toBe('(a+1)/b = √x');
  });
  it('builds calendars, Gantt charts and mock-ups from plain shapes', () => {
    const days = calendar(2026, 1, 0, 0).filter((o) => o.name.startsWith('Day '));
    expect(days).toHaveLength(28);
    const bars = ganttObjects('Plan, 2026-12-01, 3\nBuild, 2026-12-04, 6\nbad line', 0, 0).filter((o) => o.name.startsWith('Bar '));
    expect(bars.map((b) => b.width)).toEqual([bars[0].width, bars[0].width * 2]);
    expect(bars[1].x).toBe(bars[0].x + bars[0].width);
    for (const k of ['phone', 'browser', 'laptop'] as const) expect(mockup(k, 0, 0).length).toBeGreaterThan(1);
  });
});

describe('motion and brushes', () => {
  it('reveals objects one after another and draws strokes progressively', () => {
    let page = cmd.addObj(createPage(), createObj('rect', {}));
    page = cmd.addObj(page, createObj('path', { points: [[0, 0, 0.5], [0.5, 0, 0.5], [1, 0, 0.5]] }));
    const plan = timeline(page);
    expect(plan.total).toBeGreaterThan(plan.steps[1].delay);
    expect(frameAt(page, 0).order.map((i) => frameAt(page, 0).objects[i].visible)).toEqual([true, false]);
    const mid = frameAt(page, plan.steps[1].delay + plan.steps[1].duration / 2);
    expect(mid.objects[page.order[1]].points).toHaveLength(2);
    expect(frameAt(page, plan.total).objects).toEqual(page.objects);
  });
  it('stamps a custom nib along a stroke', () => {
    const d = nibPath([{ x: 0, y: 0 }, { x: 20, y: 0 }], 10, { spacing: 1, roundness: 0.5, angle: 0, scatter: 0 });
    expect(d.match(/M/g)).toHaveLength(3);
  });
});
