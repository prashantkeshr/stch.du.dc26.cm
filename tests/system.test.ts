import { describe, expect, it } from 'vitest';
import { createDoc, createObj, createPage, textStyle } from '../src/model/factory';
import { applyPins } from '../src/model/pins';
import { setSpace, setTypeStyle, typeOf } from '../src/model/tokens';
import { createComponent, instantiate, swapVariant } from '../src/model/components';
import { validateDoc } from '../src/model/validate';
import * as cmd from '../src/store/commands';
import type { Obj, Page } from '../src/model/types';

const framed = (pin: Obj['pin']) => {
  let p = cmd.addObj(createPage(), createObj('frame', { id: 'f', x: 0, y: 0, width: 200, height: 100 }));
  p = cmd.addObj(p, createObj('rect', { id: 'c', x: 20, y: 10, width: 40, height: 20, pin }), 'f');
  return p;
};
const wider = (p: Page) => cmd.patch(p, ['f'], () => ({ width: 300, height: 200 }));
const box = (o: Obj) => [o.x, o.y, o.width, o.height];

describe('resize rules', () => {
  it('keeps each child where its rule says when the frame changes size', () => {
    const run = (pin: Obj['pin']) => { const before = framed(pin); return box(applyPins(before, wider(before)).objects.c); };
    expect(run(undefined)).toEqual([20, 10, 40, 20]);
    expect(run({ x: 'end', y: 'end' })).toEqual([120, 110, 40, 20]);
    expect(run({ x: 'both', y: 'start' })).toEqual([20, 10, 140, 20]);
    expect(run({ x: 'center', y: 'center' })).toEqual([70, 60, 40, 20]);
    expect(run({ x: 'scale', y: 'scale' })).toEqual([30, 20, 60, 40]);
  });
});

describe('variants', () => {
  it('switches a copy to another design and keeps changed wording', () => {
    const make = (page: Page, id: string, fill: string, x: number) => {
      let p = cmd.addObj(page, createObj('rect', { id: `${id}-bg`, name: 'Back', x, fill }));
      p = cmd.addObj(p, createObj('text', { id: `${id}-label`, name: 'Label', x, text: textStyle({ content: id }) }));
      return createComponent(p, [`${id}-bg`, `${id}-label`])!;
    };
    const a = make(createPage(), 'on', '#00ff00', 0);
    const b = make(a.page, 'off', '#999999', 300);
    const copy = instantiate(b.page, a.id, { x: 600, y: 0 })!;
    const label = Object.values(copy.page.objects).find((o) => o.sourceId === 'on-label')!;
    const edited = cmd.patch(copy.page, [label.id], () => ({ text: textStyle({ content: 'mine' }) }));
    const next = swapVariant(edited, copy.id, b.id);
    const parts = next.objects[copy.id].children!.map((i) => next.objects[i]);
    expect(parts.map((o) => [o.sourceId, o.fill === '#999999' || o.text?.content])).toEqual([['off-bg', true], ['off-label', 'mine']]);
    expect([next.objects[copy.id].instanceOf, next.objects[copy.id].x]).toEqual([b.id, 600]);
  });
});

describe('type and spacing styles', () => {
  it('restyles everything that follows a style', () => {
    const doc = createDoc();
    doc.textStyles = [{ id: 's', name: 'Title', ...typeOf(textStyle({ size: 20 })) }];
    doc.spaces = [{ id: 'g', name: 'Gap', value: 8 }];
    doc.pages[0] = cmd.addObj(cmd.addObj(createPage(), createObj('text', { id: 't', typeToken: 's', text: textStyle({ content: 'Hello', size: 20 }) })),
      createObj('frame', { id: 'f', layout: { direction: 'row', gap: 8, padding: 4, align: 'start', hug: false, gapToken: 'g' } }));
    const next = setSpace(setTypeStyle(doc, 's', { size: 40, weight: 700 }), 'g', 24);
    expect([next.pages[0].objects.t.text!.size, next.pages[0].objects.t.text!.content, next.pages[0].objects.t.typeToken]).toEqual([40, 'Hello', 's']);
    expect([next.pages[0].objects.f.layout!.gap, next.pages[0].objects.f.layout!.padding]).toEqual([24, 4]);
    const back = validateDoc(JSON.parse(JSON.stringify({ ...next, pages: next.pages })));
    expect([back.textStyles![0].size, back.spaces![0].value, back.pages[0].objects.t.typeToken, back.pages[0].objects.f.layout!.gapToken]).toEqual([40, 24, 's', 'g']);
  });
});
