import { describe, expect, it } from 'vitest';
import { coloursOf } from '../src/model/photoColours';

const pixels = (...runs: [number, number, number, number, number][]) =>
  new Uint8ClampedArray(runs.flatMap(([n, r, g, b, a]) => Array.from({ length: n }, () => [r, g, b, a]).flat()));

describe('colours from a picture', () => {
  it('gives the most used colours first, and counts near shades as one', () => {
    const data = pixels([60, 200, 20, 30, 255], [10, 203, 22, 28, 255], [30, 10, 40, 220, 255]);
    expect(coloursOf(data)).toEqual(['#c8141e', '#0a28dc']);
  });
  it('ignores see-through pixels and stops at the number asked for', () => {
    const data = pixels([50, 0, 255, 0, 0], [5, 255, 255, 255, 255], [4, 0, 0, 0, 255], [3, 255, 0, 0, 255]);
    expect(coloursOf(data, 2)).toEqual(['#ffffff', '#000000']);
  });
  it('gives nothing for an empty picture', () => {
    expect(coloursOf(pixels([4, 1, 2, 3, 0]))).toEqual([]);
  });
});
