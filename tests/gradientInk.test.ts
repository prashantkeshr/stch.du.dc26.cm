import { describe, expect, it } from 'vitest';
import { INKS, inkGradient, inkOf, inkPhase , colourAlong } from '../src/model/gradientInk';
import { strokeLayers } from '../src/model/stroke';
import { startTool } from '../src/model/modes';

const ink = { colors: ['#ff0000', '#00ff00'], len: 100, phase: 0 };
const path = (color: string, meta: unknown) => ({ stroke: { color }, meta: { ink: meta } }) as never;

describe('rainbow and gradient inks', () => {
  it('offers many combinations, each of several colours', () => {
    expect(INKS.length).toBeGreaterThanOrEqual(12);
    for (const [, colors] of INKS) expect(colors.length).toBeGreaterThanOrEqual(2);
  });
  it('reads only well-formed colours, and gives way when the stroke is recoloured', () => {
    expect(inkOf(path('#ff0000', ink))).toEqual(ink);
    expect(inkOf(path('#123456', ink))).toBeNull();
    expect(inkOf(path('#ff0000', { ...ink, colors: ['#ff0000', 'url(x)'] }))).toBeNull();
    expect(inkOf(path('#ff0000', undefined))).toBeNull();
  });
  it('repeats the colours along the board, covering the whole stroke', () => {
    const g = inkGradient(ink, { x: 0, y: 0 }, { x: 0, y: 0, width: 300, height: 0 });
    expect(g.stops[0]).toEqual([0, '#ff0000']);
    expect(g.stops[g.stops.length - 1]).toEqual([1, '#ff0000']);
    expect(g.stops.length).toBeGreaterThan(5);
    expect(Math.hypot(g.x1 - g.x0, g.y1 - g.y0)).toBeGreaterThanOrEqual(300 * 0.9);
  });
  it('runs on from one stroke to the next', () => {
    const at = { x: 250, y: 40 };
    const g = inkGradient({ ...ink, phase: inkPhase(at, 100) }, at, { x: 250, y: 40, width: 10, height: 10 });
    const h = inkGradient(ink, { x: 0, y: 0 }, { x: 250, y: 40, width: 10, height: 10 });
    expect([g.x0, g.y0, g.x1, g.y1].map(Math.round)).toEqual([h.x0, h.y0, h.x1, h.y1].map(Math.round));
  });
  it('has effect brushes to go with them', () => {
    for (const brush of ['beads', 'shadow', 'outlined', 'glitter'] as const) expect(strokeLayers(brush, 4)?.length).toBeGreaterThan(0);
  });
});

describe('the tool in hand when a board opens', () => {
  it('is the pen on a whiteboard or sketch, and on a blank board otherwise', () => {
    expect(startTool('board', false)).toBe('pencil');
    expect(startTool('sketch', false)).toBe('pencil');
    expect(startTool('all', true)).toBe('pencil');
    expect(startTool('all', false)).toBeNull();
    expect(startTool('studio', true)).toBeNull();
  });
});

describe('the colour at a place along a mix', () => {
  it('runs from one colour to the next and round again', () => {
    const at = (x: number) => colourAlong(['#000000', '#ffffff'], 200, { x, y: 0 });
    const across = 200 / (1 / Math.hypot(1, 0.35)); // one full mix, measured sideways
    expect(at(0)).toBe('#000000');
    expect(at(across / 4)).toBe('#808080');
    expect(at(across / 2)).toBe('#ffffff');
    expect(at(across)).toBe('#000000');
    expect(at(-across / 2)).toBe('#ffffff');
  });
});
