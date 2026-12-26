import { describe, expect, it } from 'vitest';
import { affine } from '../src/model/mesh';
import { exposureFuse, focusStack, panorama } from '../src/model/merge';
import { readPsd, writePsd } from '../src/model/psd';
import type { Pixels } from '../src/model/retouch';

const make = (w: number, h: number, f: (x: number, y: number) => number): Pixels => {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = f(x, y); data.set([v, v, v, 255], (y * w + x) * 4); }
  return { data, width: w, height: h };
};
const speckle = (x: number, y: number) => ((Math.imul(x * 73 + y * 151 + x * y * 7, 2654435761) >>> 24));

describe('mesh warp', () => {
  it('finds the transform that carries one triangle onto another', () => {
    const [a, b, c, d, e, f] = affine([{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 0, y: 10 }], [{ x: 5, y: 5 }, { x: 25, y: 5 }, { x: 5, y: 15 }]);
    expect([a, b, c, d, e, f]).toEqual([2, 0, 0, 1, 5, 5]);
  });
});

describe('combining pictures', () => {
  it('lines up two overlapping views into one wide one', () => {
    const left = make(80, 40, speckle), right = make(80, 40, (x, y) => speckle(x + 50, y));
    const out = panorama([left, right]);
    expect([out.width, out.height]).toEqual([130, 40]);
    expect(out.data[(10 * 130 + 120) * 4]).toBe(speckle(120, 10));
  });
  it('keeps whichever picture is sharp at each place', () => {
    const a = make(20, 10, (x, y) => (x < 10 ? speckle(x, y) : 128)), b = make(20, 10, (x, y) => (x >= 10 ? speckle(x, y) : 128));
    const out = focusStack([a, b]);
    expect(out.data[(5 * 20 + 4) * 4]).toBe(speckle(4, 5));
    expect(out.data[(5 * 20 + 15) * 4]).toBe(speckle(15, 5));
  });
  it('takes the well-lit exposure for each pixel', () => {
    const out = exposureFuse([make(2, 1, (x) => (x ? 120 : 2)), make(2, 1, (x) => (x ? 254 : 130))]);
    expect(out.data[0]).toBeGreaterThan(115);
    expect(out.data[4]).toBeLessThan(135);
  });
});

describe('PSD files', () => {
  it('writes layers that read back the same', () => {
    const red = make(3, 2, () => 200);
    const file = writePsd(10, 8, [{ name: 'Back', x: 0, y: 0, opacity: 1, visible: true, blend: 'normal', pixels: make(10, 8, (x) => x * 20) }, { name: 'Red', x: 4, y: 5, opacity: 0.5, visible: false, blend: 'multiply', pixels: red }]);
    const back = readPsd(file);
    expect([back.width, back.height, back.layers.length]).toEqual([10, 8, 2]);
    expect(back.layers[1]).toMatchObject({ name: 'Red', x: 4, y: 5, visible: false, blend: 'multiply' });
    expect(back.layers[1].opacity).toBeCloseTo(0.5, 1);
    expect([...back.layers[1].pixels.data]).toEqual([...red.data]);
  });
  it('refuses files that are not PSD or are absurdly large', () => {
    expect(() => readPsd(new Uint8Array([1, 2, 3, 4]))).toThrow();
    const huge = writePsd(1, 1, []);
    new DataView(huge.buffer).setUint32(14, 100000);
    expect(() => readPsd(huge)).toThrow(/large/);
  });
});
