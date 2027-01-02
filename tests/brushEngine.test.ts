import { zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { CURVES, curve, dabOf, ENGINE, mixPigment, noise } from '../src/model/brushEngine';
import { procreateShapes } from '../src/model/procreate';

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

describe('brush engine', () => {
  it('mixes like paint: blue and yellow give green, and a colour mixed with itself stays', () => {
    const [r, g, b] = rgb(mixPigment('#1440dc', '#f5dc14', 0.5));
    expect(g).toBeGreaterThan(r);
    expect(g).toBeGreaterThan(b);
    expect(mixPigment('#d64545', '#d64545', 0.5)).toBe('#d64545');
    expect(mixPigment('#000000', '#ffffff', 0)).toBe('#000000');
    expect(mixPigment('#000000', '#ffffff', 1)).toBe('#ffffff');
  });
  it('shapes pen pressure by the chosen curve', () => {
    expect(curve('off', 0.1)).toBe(1);
    expect(curve('even', 0.5)).toBeCloseTo(0.5);
    expect(curve('soft', 0.25)).toBeGreaterThan(curve('even', 0.25));
    expect(curve('firm', 0.25)).toBeLessThan(curve('even', 0.25));
    for (const k of CURVES) expect(curve(k, 1)).toBe(1);
  });
  it('varies each touch only as much as asked', () => {
    expect(dabOf(ENGINE, 20, 0.5, () => 0.9)).toEqual({ r: 20, alpha: 1, angle: 0, dx: 0, dy: 0, shift: 0 });
    const wild = dabOf({ ...ENGINE, flow: 50, sizeJitter: 100, angleJitter: 100, scatter: 100, colorJitter: 100 }, 20, 0.5, () => 0.75);
    expect(wild.r).toBeLessThan(20);
    expect(wild.alpha).toBe(0.5);
    expect(wild.angle).not.toBe(0);
    expect(wild.dx).not.toBe(0);
    expect(wild.shift).not.toBe(0);
  });
  it('makes the same paper grain every time', () => {
    expect([...noise(8, 1)]).toEqual([...noise(8, 1)]);
    expect(new Set(noise(16, 1)).size).toBeGreaterThan(20);
  });
  it('finds the brush shapes inside a Procreate file or set', () => {
    const png = new Uint8Array([137, 80, 78, 71]);
    const set = zipSync({ 'Inky/Shape.png': png, 'Inky/Grain.png': png, 'Dry/Shape.png': png, 'brushset.plist': png });
    expect(procreateShapes(set).map((s) => s.name)).toEqual(['Inky', 'Dry']);
    expect(procreateShapes(zipSync({ 'Shape.png': png, 'Brush.archive': png })).map((s) => s.name)).toEqual(['']);
    expect(() => procreateShapes(zipSync({ 'a.txt': png }))).toThrow(/brush shape/i);
  });
});
