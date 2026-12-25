import { describe, expect, it } from 'vitest';
import { createObj, createPage } from '../src/model/factory';
import { BRUSHES, strokeLayers } from '../src/model/stroke';
import { nightPage, NIGHT_INK } from '../src/model/night';
import { validateDoc } from '../src/model/validate';
import { createDoc } from '../src/model/factory';
import * as cmd from '../src/store/commands';
import { toSvg } from '../src/export/svg';

const box = (x: number, y: number, width: number, height: number) => ({ x, y, width, height });
const line = (extra: object = {}) => createObj('path', { ...box(0, 0, 100, 40), points: [[0, 0, 0.5], [0.5, 1, 0.5], [1, 0, 0.5]], fill: null, stroke: { color: '#1c1d21', width: 6, dash: 'solid' }, ...extra });

describe('brushes', () => {
  it('offers pencil, crayon, airbrush and neon as layered strokes', () => {
    const ids = BRUSHES.map(([id]) => id);
    for (const b of ['pencil', 'crayon', 'airbrush', 'neon'] as const) {
      expect(ids).toContain(b);
      expect(strokeLayers(b, 6)!.length).toBeGreaterThan(1);
    }
    expect(strokeLayers(undefined, 6)).toBeNull();
  });

  it('keeps the brush when a project is opened again and draws its layers in SVG', () => {
    const o = line({ brush: 'neon' });
    const doc = createDoc('d');
    doc.pages[0] = cmd.addObj(doc.pages[0], o);
    expect(validateDoc(JSON.parse(JSON.stringify(doc))).pages[0].objects[o.id].brush).toBe('neon');
    const svg = toSvg(doc.pages[0], { box: box(0, 0, 120, 60), ids: [o.id], background: null, images: {}, measure: () => (s: string) => s.length * 7 });
    expect(svg.match(/<path /g)!.length).toBe(strokeLayers('neon', 6)!.length);
  });
});

describe('black canvas in dark mode', () => {
  it('shows dark ink as light, but leaves ink that sits on a light sheet or shape', () => {
    const loose = line();
    const card = createObj('rect', { ...box(200, 0, 100, 100), fill: '#fdeb9c', stroke: null });
    const frame = createObj('frame', box(400, 0, 200, 200));
    let page = createPage();
    for (const o of [loose, card, frame]) page = cmd.addObj(page, o);
    const onSheet = line({ x: 420 });
    page = cmd.addObj(page, onSheet, frame.id);
    const seen = nightPage(page);
    expect(seen.objects[loose.id].stroke!.color).toBe(NIGHT_INK);
    expect(seen.objects[card.id].fill).toBe('#fdeb9c');
    expect(seen.objects[onSheet.id].stroke!.color).toBe('#1c1d21');
    expect(page.objects[loose.id].stroke!.color).toBe('#1c1d21');
  });
});
