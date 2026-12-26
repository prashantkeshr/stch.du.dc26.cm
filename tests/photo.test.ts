import { describe, expect, it } from 'vitest';
import { push, removeSelected } from '../src/model/retouch';

/** A w by h picture whose red channel comes from the column. */
const picture = (w: number, h: number, red: (x: number) => number) => ({
  width: w, height: h,
  data: Uint8ClampedArray.from({ length: w * h * 4 }, (_, i) => (i % 4 === 0 ? red((i >> 2) % w) : 255)),
});

describe('removing what is selected', () => {
  it('fills the hole from the pixels around it and leaves the rest', () => {
    const img = picture(7, 7, () => 80);
    const mask = new Uint8Array(49);
    for (const i of [17, 23, 24, 25, 31]) { mask[i] = 1; img.data[i * 4] = 250; }
    removeSelected(img, mask);
    for (const i of [17, 23, 24, 25, 31]) expect(img.data[i * 4]).toBe(80);
    expect(img.data[0]).toBe(80);
  });
});

describe('push (liquify) brush', () => {
  it('drags pixels along the stroke only inside the brush', () => {
    const img = picture(21, 21, (x) => x * 10);
    push(img, 10, 10, 6, 4, 0);
    expect(img.data[(10 * 21 + 10) * 4]).toBeLessThan(100);
    expect(img.data[(10 * 21 + 20) * 4]).toBe(200);
    expect(img.data[0]).toBe(0);
  });
});
