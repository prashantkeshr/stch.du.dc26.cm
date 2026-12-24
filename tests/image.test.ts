import { describe, expect, it } from 'vitest';
import { createDoc, createObj, createPage } from '../src/model/factory';
import { FILTERS, filterCss, removeBackground, setCrop } from '../src/model/image';
import { validateDoc } from '../src/model/validate';
import { toSvg } from '../src/export/svg';
import * as cmd from '../src/store/commands';

describe('adjustments', () => {
  it('lists only what was changed', () => {
    expect(filterCss({ brightness: 120, contrast: 100, grayscale: 100 })).toBe('brightness(120%) grayscale(100%)');
    expect(filterCss(undefined)).toBe('');
    expect(FILTERS.length).toBeGreaterThan(4);
  });
});

describe('crop', () => {
  const full = createObj('image', { x: 0, y: 0, width: 200, height: 100 });
  it('keeps the picture still while trimming its box, and can be undone to full', () => {
    const cut = setCrop(full, { x: 0.25, y: 0, w: 0.5, h: 1 });
    expect([cut.x, cut.width, cut.height]).toEqual([50, 100, 100]);
    const back = setCrop(cut, { x: 0, y: 0, w: 1, h: 1 });
    expect([back.x, back.width, back.crop]).toEqual([0, 200, undefined]);
  });
  it('is written to SVG and survives validation', () => {
    const doc = createDoc();
    doc.pages[0] = cmd.addObj(createPage(), { ...setCrop(full, { x: 0.25, y: 0, w: 0.5, h: 1 }), id: 'i', assetId: 'a', adjust: { sepia: 80 } });
    const page = validateDoc(JSON.parse(JSON.stringify(doc))).pages[0];
    expect(page.objects.i.crop).toEqual({ x: 0.25, y: 0, w: 0.5, h: 1 });
    const out = toSvg(page, { box: { x: 0, y: 0, width: 200, height: 100 }, ids: ['i'], background: null, images: { a: 'data:image/png;base64,AA==' }, measure: () => () => 0 });
    expect(out).toContain('viewBox="0.25 0 0.5 1"');
    expect(out).toContain('sepia(80%)');
  });
});

describe('background removal', () => {
  it('clears the plain colour reaching the edges, not the same colour enclosed by the subject', () => {
    // 5×5: white surround, a black ring, one white pixel in the middle.
    const px = new Uint8ClampedArray(5 * 5 * 4).fill(255);
    for (let y = 1; y <= 3; y++) for (let x = 1; x <= 3; x++) if (x !== 2 || y !== 2) px.set([0, 0, 0, 255], (y * 5 + x) * 4);
    expect(removeBackground(px, 5, 5, 20)).toBe(16);
    expect([px[3], px[(1 * 5 + 1) * 4 + 3], px[(2 * 5 + 2) * 4 + 3]]).toEqual([0, 255, 255]);
  });
});
