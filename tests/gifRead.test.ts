import { describe, expect, it } from 'vitest';
import { encodeGif } from '../src/export/gif';
import { decodeGif } from '../src/model/gifRead';

const solid = (w: number, h: number, ...rgb: number[]) => new Uint8ClampedArray(Array.from({ length: w * h }, () => [...rgb, 255]).flat());
const pixel = (f: Uint8ClampedArray, w: number, x: number, y: number) => [...f.slice((y * w + x) * 4, (y * w + x) * 4 + 4)];
const all = (bytes: Uint8Array, most = 60) => { const frames: Uint8ClampedArray[] = []; const info = decodeGif(bytes, most, (f) => frames.push(f.slice())); return { ...info, frames }; };

// A 2 × 4 interlaced picture whose rows are red, green, blue, white: stored in the order 0, 2, 1, 3.
const interlaced = () => {
  const codes: number[] = [];
  for (const c of [0, 0, 2, 2, 1, 1, 3, 3]) codes.push(4, c);
  codes.push(5);
  let bits = 0, n = 0; const data: number[] = [];
  for (const c of codes) { bits |= c << n; n += 3; while (n >= 8) { data.push(bits & 255); bits >>= 8; n -= 8; } }
  if (n) data.push(bits & 255);
  return Uint8Array.from([...'GIF89a'].map((c) => c.charCodeAt(0)).concat([2, 0, 4, 0, 0x81, 0, 0, 255, 0, 0, 0, 255, 0, 0, 0, 255, 255, 255, 255, 0x2c, 0, 0, 0, 0, 2, 0, 4, 0, 0x40, 2, data.length, ...data, 0, 0x3b]));
};

describe('reading a GIF', () => {
  it('gets back what the app itself writes', () => {
    const noisy = new Uint8ClampedArray(Array.from({ length: 64 * 64 }, (_, i) => [((i * 7) % 8) * 32, ((i * 13) % 8) * 32, 0, 255]).flat());
    const { width, height, total, frames } = all(encodeGif([solid(64, 64, 255, 0, 0), noisy], 64, 64, 100));
    expect([width, height, total, frames.length]).toEqual([64, 64, 2, 2]);
    expect(pixel(frames[0], 64, 63, 63)).toEqual([255, 0, 0, 255]);
    for (const [x, y] of [[0, 0], [31, 7], [63, 63]]) expect(pixel(frames[1], 64, x, y).map((v) => v >> 5)).toEqual(pixel(noisy, 64, x, y).map((v) => v >> 5));
  });
  it('puts interlaced rows where they belong', () => {
    const [f] = all(interlaced()).frames;
    expect([0, 1, 2, 3].map((y) => pixel(f, 2, 0, y).slice(0, 3))).toEqual([[255, 0, 0], [0, 255, 0], [0, 0, 255], [255, 255, 255]]);
  });
  it('stops at the number asked for and still says how many there were', () => {
    const r = all(encodeGif([1, 2, 3, 4].map((i) => solid(4, 4, i * 60, 0, 0)), 4, 4, 100), 2);
    expect([r.frames.length, r.total]).toEqual([2, 4]);
  });
  it('refuses what is not a GIF, or one far too large', () => {
    expect(() => all(new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14]))).toThrow(/GIF/);
    expect(() => all(Uint8Array.from([...'GIF89a'].map((c) => c.charCodeAt(0)).concat([255, 255, 255, 255, 0, 0, 0])))).toThrow(/large/);
  });
});
