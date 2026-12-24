import { describe, expect, it } from 'vitest';
import { createDoc, createObj, createPage, textStyle } from '../src/model/factory';
import { applyAutoLayout } from '../src/model/autolayout';
import { recolourToken } from '../src/model/tokens';
import { slides } from '../src/model/slides';
import { fitOnPaper } from '../src/export/paper';
import { toHtml } from '../src/export/html';
import { validateDoc } from '../src/model/validate';
import * as cmd from '../src/store/commands';
import type { Obj } from '../src/model/types';

const framed = (layout: Obj['layout']) => {
  let page = cmd.addObj(createPage(), createObj('frame', { id: 'f', x: 0, y: 0, width: 500, height: 300, layout }));
  page = cmd.addObj(page, createObj('rect', { id: 'b', x: 300, y: 90, width: 50, height: 40 }), 'f');
  return cmd.addObj(page, createObj('rect', { id: 'a', x: 40, y: 10, width: 100, height: 20 }), 'f');
};

describe('frame auto layout', () => {
  it('stacks children in reading order with gap and padding', () => {
    const o = applyAutoLayout(framed({ direction: 'row', gap: 10, padding: 20, align: 'center', hug: false })).objects;
    expect([o.a.x, o.b.x, o.a.y, o.b.y]).toEqual([20, 130, 140, 130]);
  });
  it('can shrink the frame around its content', () => {
    const o = applyAutoLayout(framed({ direction: 'column', gap: 8, padding: 16, align: 'start', hug: true })).objects;
    expect([o.f.width, o.f.height]).toEqual([132, 100]);
  });
  it('returns the same page when nothing moves', () => {
    const once = applyAutoLayout(framed({ direction: 'row', gap: 10, padding: 20, align: 'start', hug: false }));
    expect(applyAutoLayout(once)).toBe(once);
  });
});

describe('colour styles', () => {
  it('recolours everything linked, and a manual colour breaks the link', () => {
    const doc = createDoc();
    doc.tokens = [{ id: 't', name: 'Brand', color: '#000000' }];
    doc.pages[0] = cmd.addObj(cmd.addObj(doc.pages[0], createObj('rect', { id: 'a', fillToken: 't' })), createObj('rect', { id: 'b', fillToken: 't' }));
    doc.pages[0] = cmd.patch(doc.pages[0], ['b'], () => ({ fill: '#ffffff' }));
    const next = recolourToken(doc, 't', '#ff0000');
    expect([next.tokens![0].color, next.pages[0].objects.a.fill, next.pages[0].objects.b.fill]).toEqual(['#ff0000', '#ff0000', '#ffffff']);
    expect(validateDoc(JSON.parse(JSON.stringify(next))).tokens).toEqual(next.tokens);
  });
});

describe('slides, print and HTML', () => {
  const page = () => {
    let p = cmd.addObj(createPage(), createObj('frame', { id: 'two', name: 'Two', x: 500, y: 0, width: 400, height: 300 }));
    p = cmd.addObj(p, createObj('frame', { id: 'one', name: 'One', x: 0, y: 10, width: 400, height: 300 }));
    return cmd.addObj(p, createObj('rect', { id: 'go', x: 20, y: 30, width: 100, height: 40, link: 'two', text: textStyle({ content: '<Next>' }) }), 'one');
  };
  it('orders frames as they read', () => expect(slides(page())).toEqual(['one', 'two']));
  it('fits a drawing on paper, turning the sheet to suit', () => {
    const wide = fitOnPaper({ width: 2000, height: 1000 }, 'a4', 36);
    expect([Math.round(wide.page[0]), Math.round(wide.page[1])]).toEqual([842, 595]);
    expect(wide.w).toBeCloseTo(770, 0);
    expect(wide.y).toBeCloseTo((wide.page[1] - wide.h) / 2);
  });
  it('writes frames and their links as escaped, script-free HTML', () => {
    const out = toHtml(page(), ['one', 'two'], () => '<svg></svg>');
    expect(out).toContain('id="f-two"');
    expect(out).toContain('href="#f-two"');
    expect(out).toContain('&#60;Next&#62;');
    expect(out).not.toContain('<script');
  });
});
