import { describe, expect, it } from 'vitest';
import { BLENDS, NO_ADJUSTMENT, adjustPixel, composite, type Layer } from '../src/model/layers';
import { transformSelection, type Pixels } from '../src/model/retouch';
import { createDoc, createObj } from '../src/model/factory';
import { validateDoc } from '../src/model/validate';

const image = (w: number, h: number, paint: (x: number, y: number) => number[]): Pixels => {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) data.set(paint(x, y), (y * w + x) * 4);
  return { data, width: w, height: h };
};
const at = (p: Pixels, x: number, y: number) => [...p.data.slice((y * p.width + x) * 4, (y * p.width + x) * 4 + 4)];
const layer = (p: Partial<Layer>): Layer => ({ id: 'a', name: 'a', visible: true, opacity: 1, blend: 'normal', ...p });
const flat = (layers: Layer[], w = 1, h = 1) => composite(layers, image(w, h, () => [0, 0, 0, 0]));
const over = (blend: Layer['blend'], under: number[], top: number[]) =>
  at(flat([layer({ pixels: image(1, 1, () => under) }), layer({ blend, pixels: image(1, 1, () => top) })]), 0, 0);

describe('blend modes', () => {
  it('offers the usual sixteen', () => expect(BLENDS).toHaveLength(16));
  it('difference, dodge and the colour modes work', () => {
    expect(over('difference', [200, 50, 10, 255], [50, 60, 10, 255])).toEqual([150, 10, 0, 255]);
    expect(over('color-dodge', [100, 0, 100, 255], [255, 0, 0, 255])).toEqual([255, 0, 100, 255]);
    const grey = over('color', [200, 100, 50, 255], [128, 128, 128, 255]);
    expect(grey[0]).toBe(grey[1]);
    expect(over('luminosity', [255, 0, 0, 255], [255, 255, 255, 255])).toEqual([255, 255, 255, 255]);
  });
});

describe('adjustment layers', () => {
  const adjusted = (p: object, c = [100, 100, 100]) => adjustPixel(c, { ...NO_ADJUSTMENT, ...p });
  it('levels stretch and lift', () => {
    expect(adjusted({ black: 100 })[0]).toBe(0);
    expect(adjusted({ white: 100 })[0]).toBe(255);
    expect(adjusted({ gamma: 2 })[0]).toBeGreaterThan(150);
  });
  it('curves move the tones they are set on', () => {
    expect(adjusted({ midtones: 40 })[0]).toBeGreaterThan(125);
    expect(adjusted({ midtones: 40 }, [0, 0, 0])[0]).toBe(0);
    expect(adjusted({ shadows: 40 }, [64, 64, 64])[0]).toBeGreaterThan(90);
  });
  it('hue turns colours round', () => {
    const [r, g, b] = adjusted({ hue: 120 }, [255, 0, 0]);
    expect(g).toBeGreaterThan(r);
    expect(g).toBeGreaterThan(b);
  });
});

describe('layer styles', () => {
  const dot = () => image(9, 9, (x, y) => (x >= 3 && x <= 5 && y >= 3 && y <= 5 ? [255, 0, 0, 255] : [0, 0, 0, 0]));
  const styled = (style: Layer['style']) => flat([layer({ pixels: dot(), style })], 9, 9);
  it('draws an outline outside, a shadow below and a bevel on the edge', () => {
    expect(at(styled({ stroke: { color: '#0000ff', width: 1 } }), 2, 4)).toEqual([0, 0, 255, 255]);
    expect(at(styled({ shadow: { color: '#000000', x: 3, y: 0, blur: 0 } }), 7, 4)[3]).toBeGreaterThan(100);
    expect(at(styled({ glow: { color: '#00ff00', blur: 2 } }), 2, 4)[1]).toBeGreaterThan(100);
    const bevel = styled({ bevel: { size: 1 } });
    expect(at(bevel, 3, 3)[1]).toBeGreaterThan(at(bevel, 5, 5)[1]);
  });
});

describe('moving a selected area', () => {
  const img = image(8, 8, (x, y) => (x < 2 && y < 2 ? [255, 0, 0, 255] : [0, 0, 0, 0]));
  const mask = new Uint8Array(64).map((_, i) => (i % 8 < 2 && i < 16 ? 1 : 0));
  it('moves, grows and turns it, leaving a hole behind', () => {
    const moved = transformSelection(img, mask, { dx: 4, dy: 0, scale: 1, turn: 0 });
    expect(at(moved.pixels, 4, 0)).toEqual([255, 0, 0, 255]);
    expect(at(moved.pixels, 0, 0)[3]).toBe(0);
    expect(moved.mask[4]).toBe(1);
    expect(transformSelection(img, mask, { dx: 0, dy: 0, scale: 2, turn: 0 }).mask.reduce((a, v) => a + v, 0)).toBe(9);
    expect(transformSelection(img, mask, { dx: 0, dy: 0, scale: 1, turn: 90 }).mask.reduce((a, v) => a + v, 0)).toBe(4);
  });
});

it('new layer settings survive saving', () => {
  const list = [{ name: 'a', visible: true, opacity: 1, blend: 'difference' as const, asset: 'x', style: { stroke: { color: '#0000ff', width: 3 }, bevel: { size: 2 } } },
    { name: 'b', visible: true, opacity: 1, blend: 'normal' as const, adjust: { ...NO_ADJUSTMENT, hue: 30, black: 10 } }];
  const o = createObj('image', { assetId: 'x', layers: { flat: 'x', list } });
  const doc = createDoc();
  doc.pages[0] = { ...doc.pages[0], objects: { [o.id]: o }, order: [o.id] };
  const back = validateDoc(JSON.parse(JSON.stringify(doc))).pages[0].objects[o.id].layers?.list;
  expect(back?.[0].blend).toBe('difference');
  expect(back?.[0].style).toEqual(list[0].style);
  expect(back?.[1].adjust).toMatchObject({ hue: 30, black: 10 });
});
