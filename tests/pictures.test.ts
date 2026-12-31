import { describe, expect, it } from 'vitest';
import { adjustPixel, composite, NO_ADJUSTMENT, type Layer } from '../src/model/layers';
import { readPsd, writePsd } from '../src/model/psd';
import { quickSelect, type Pixels } from '../src/model/retouch';
import { rawPreview, readTiff, writeTiff } from '../src/model/tiff';

const px = (w: number, h: number, rgba: number[]): Pixels => ({ data: new Uint8ClampedArray(rgba), width: w, height: h });
const two = px(2, 1, [255, 0, 0, 255, 0, 0, 255, 128]);

describe('curve on an adjustment layer', () => {
  it('bends tones through the points dragged', () => {
    expect(adjustPixel([64, 64, 64], { ...NO_ADJUSTMENT, curve: [{ x: 64, y: 128 }] })[0]).toBe(128);
  });
});

describe('TIFF', () => {
  it('writes and reads back the same pixels', () => {
    const back = readTiff(writeTiff(two));
    expect([back.width, back.height, [...back.data]]).toEqual([2, 1, [...two.data]]);
  });
  it('writes four inks for print', () => {
    const bytes = writeTiff(two, true);
    expect([...readTiff(bytes).data.slice(0, 4)]).toEqual([255, 0, 0, 255]);
  });
  it('rejects other files', () => expect(() => readTiff(new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]))).toThrow());
  it('finds the largest preview picture inside a camera file', () => {
    const jpeg = (n: number) => [0xff, 0xd8, 0xff, 0xda, 0, 2, ...Array(n).fill(7), 0xff, 0xd9];
    const file = new Uint8Array([1, 2, 3, ...jpeg(4), 9, 9, ...jpeg(40), 5]);
    expect(rawPreview(file)!.length).toBe(jpeg(40).length);
    expect(rawPreview(new Uint8Array(20))).toBeNull();
  });
});

describe('layer folders and live filters', () => {
  const layer = (p: Partial<Layer>): Layer => ({ id: 'a', name: 'a', visible: true, opacity: 1, blend: 'normal', pixels: px(1, 1, [100, 100, 100, 255]), ...p });
  it('hides layers in a hidden folder', () => expect(composite([layer({ folder: 'F', folderOff: true })], px(1, 1, [0, 0, 0, 0])).data[3]).toBe(0));
  it('applies filters on the way out and leaves the pixels alone', () => {
    const l = layer({ filters: { duotone: 100 } });
    const out = composite([l], px(1, 1, [0, 0, 0, 0]));
    expect(out.data[0]).not.toBe(100);
    expect(l.pixels!.data[0]).toBe(100);
  });
  it('keeps folders and masks in a PSD', () => {
    const one = px(1, 1, [10, 20, 30, 255]);
    const base = { x: 0, y: 0, opacity: 1, visible: true, blend: 'normal' as const, pixels: one };
    const psd = readPsd(writePsd(1, 1, [{ ...base, name: 'under' }, { ...base, name: 'in', group: 'Faces', mask: px(1, 1, [0, 0, 0, 90]) }, { ...base, name: 'over' }]));
    expect(psd.layers.map((l) => [l.name, l.group])).toEqual([['under', undefined], ['in', 'Faces'], ['over', undefined]]);
    expect(psd.layers[1].mask!.data[3]).toBe(90);
    expect([...psd.layers[1].pixels.data]).toEqual([10, 20, 30, 255]);
  });
});

describe('quick selection', () => {
  it('grows over the colour under the brush and stops at another', () => {
    const img = px(6, 1, [0, 0, 0, 255, 0, 0, 0, 255, 0, 0, 0, 255, 255, 255, 255, 255, 255, 255, 255, 255, 255, 255, 255, 255]);
    expect([...quickSelect(img, 0, 0, 2, null)]).toEqual([1, 1, 1, 0, 0, 0]);
  });
});
