import { describe, expect, it } from 'vitest';
import { parseAbr, shrink, stampFromRgba } from '../src/model/brushes';
import { dab, wetColor, type Pixels } from '../src/model/retouch';
import { wheelColor } from '../src/model/color';

const be = (bytes: number, v: number) => Array.from({ length: bytes }, (_, i) => (v >> ((bytes - 1 - i) * 8)) & 255);
const text = (s: string) => [...s].map((c) => c.charCodeAt(0));
const bounds = (w: number, h: number) => [...be(4, 0), ...be(4, 0), ...be(4, h), ...be(4, w)];

describe('Photoshop brush files', () => {
  it('reads a version 6 sampled brush, raw and run-length packed', () => {
    for (const [compression, pixels] of [[0, [0, 255, 255, 0]], [1, [...be(2, 3), ...be(2, 3), 1, 0, 255, 1, 255, 0]]] as const) {
      const body = [...Array(47).fill(0), ...bounds(2, 2), ...be(2, 8), compression, ...pixels];
      const sample = [...be(4, body.length), ...body, ...Array((4 - (body.length % 4)) % 4).fill(0)];
      const file = new Uint8Array([...be(2, 6), ...be(2, 1), ...text('8BIMsamp'), ...be(4, sample.length), ...sample]);
      const [tip] = parseAbr(file);
      expect([tip.width, tip.height, [...tip.alpha]]).toEqual([2, 2, [0, 255, 255, 0]]);
    }
  });
  it('reads a version 1 brush and refuses other files', () => {
    const body = [...be(4, 0), ...be(2, 25), 1, ...Array(8).fill(0), ...bounds(2, 1), ...be(2, 8), 0, 10, 200];
    const [tip] = parseAbr(new Uint8Array([...be(2, 1), ...be(2, 1), ...be(2, 2), ...be(4, body.length), ...body]));
    expect([...tip.alpha]).toEqual([10, 200]);
    expect(() => parseAbr(new Uint8Array([1, 2, 3, 4, 5]))).toThrow();
  });
});

describe('picture brush tips', () => {
  it('paints where the picture is dark, or where it is solid if it has see-through parts', () => {
    expect([...stampFromRgba(new Uint8ClampedArray([0, 0, 0, 255, 255, 255, 255, 255]), 2, 1).alpha]).toEqual([255, 0]);
    expect([...stampFromRgba(new Uint8ClampedArray([255, 255, 255, 255, 0, 0, 0, 0]), 2, 1).alpha]).toEqual([255, 0]);
    expect(shrink({ width: 400, height: 200, alpha: new Uint8Array(80000) }, 100)).toMatchObject({ width: 100, height: 50 });
  });
  it('stamps its own shape', () => {
    const img: Pixels = { data: new Uint8ClampedArray(64), width: 4, height: 4 };
    dab(img, 2, 2, 2, { mode: 'paint', color: [255, 0, 0] }, null, 0.3, { width: 2, height: 2, alpha: new Uint8Array([255, 0, 0, 0]) });
    expect(img.data[0 * 4 + 3]).toBe(255);
    expect(img.data[(3 * 4 + 3) * 4 + 3]).toBe(0);
  });
});

describe('wet paint and the colour wheel', () => {
  it('picks up the colour already there', () => {
    const img: Pixels = { data: new Uint8ClampedArray([0, 0, 255, 255]), width: 1, height: 1 };
    const mixed = wetColor(img, 0, 0, 4, [255, 0, 0], [255, 0, 0], 1);
    expect(mixed[2]).toBeGreaterThan(0);
    expect(mixed[0]).toBeLessThan(255);
    expect(wetColor(img, 0, 0, 4, [255, 0, 0], [255, 0, 0], 0)).toEqual([255, 0, 0]);
  });
  it('gives hue around the wheel and strength outward', () => {
    expect(wheelColor(1, 0, 1)).toBe('#ff0000');
    expect(wheelColor(-1, 0, 1)).toBe('#00ffff');
    expect(wheelColor(0, 0, 1)).toBe('#ffffff');
    expect(wheelColor(5, 0, 0.5)).toBe('#800000');
  });
});
