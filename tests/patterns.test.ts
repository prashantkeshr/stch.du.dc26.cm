import { describe, expect, it } from 'vitest';
import { toSvg } from '../src/export/svg';
import { createDoc, createObj, createPage } from '../src/model/factory';
import { PAPER_STYLES, PATTERNS, patternSvg } from '../src/model/patterns';
import { validateDoc } from '../src/model/validate';
import * as cmd from '../src/store/commands';

const measure = () => (s: string) => s.length * 8;

describe('pattern fills and paper', () => {
  it('describes each pattern once, as a tile that SVG can repeat', () => {
    expect(Object.keys(PATTERNS).length).toBeGreaterThanOrEqual(10);
    expect(Object.keys(PAPER_STYLES).length).toBeGreaterThanOrEqual(5);
    const svg = patternSvg('p1', PATTERNS.hatch, '#ff0000', 2, 5, 6);
    expect(svg).toContain('<pattern id="p1"');
    expect(svg).toContain('#ff0000');
    expect(svg).toContain('scale(2)');
  });

  it('keeps a patterned fill and paper style in the SVG export and through saving', () => {
    const box = createObj('rect', { x: 0, y: 0, width: 100, height: 100, pattern: { kind: 'dots', color: '#112233', scale: 1 } });
    let page = cmd.addObj({ ...createPage(), paper: 'lined' }, box);
    const svg = toSvg(page, { box: { x: 0, y: 0, width: 100, height: 100 }, ids: page.order, background: '#ffffff', images: {}, measure });
    expect(svg.match(/<pattern /g)).toHaveLength(2);
    const doc = createDoc('x');
    const back = validateDoc(JSON.parse(JSON.stringify({ ...doc, pages: [{ ...page, id: doc.activePageId }] })));
    expect(back.pages[0].paper).toBe('lined');
    expect(back.pages[0].objects[box.id].pattern).toEqual({ kind: 'dots', color: '#112233', scale: 1 });
  });

  it('drops a pattern or paper it does not know', () => {
    const box = createObj('rect', { x: 0, y: 0, width: 10, height: 10 });
    const page = cmd.addObj(createPage(), box);
    const doc = createDoc('x');
    const raw = JSON.parse(JSON.stringify({ ...doc, pages: [{ ...page, id: doc.activePageId, paper: '<svg>' }] }));
    raw.pages[0].objects[box.id].pattern = { kind: '__proto__', color: 'red', scale: 1 };
    const back = validateDoc(raw);
    expect(back.pages[0].paper).toBeUndefined();
    expect(back.pages[0].objects[box.id].pattern).toBeUndefined();
  });
});
