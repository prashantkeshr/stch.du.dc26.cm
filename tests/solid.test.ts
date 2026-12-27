import { describe, expect, it } from 'vitest';
import { SOLIDS, extrude, mesh, render, snapIso, toObj } from '../src/model/solid';
import { createObj } from '../src/model/factory';

describe('isometric drawing', () => {
  it('holds a line to upright or 30 degrees', () => {
    const to = snapIso({ x: 0, y: 0 }, { x: 100, y: -50 });
    expect(Math.atan2(-to.y, to.x) * 180 / Math.PI).toBeCloseTo(30, 5);
    expect(snapIso({ x: 0, y: 0 }, { x: 2, y: 80 }).x).toBeCloseTo(0, 5);
  });
});

describe('solids', () => {
  it('shows three faces of a turned box, lit differently', () => {
    const faces = render(mesh('box'), { yaw: 45, pitch: 30, size: 100, color: '#4060c0', at: { x: 0, y: 0 } });
    expect(faces).toHaveLength(3);
    expect(new Set(faces.map((o) => o.fill)).size).toBe(3);
  });
  it('builds every solid and writes it as OBJ', () => {
    for (const [kind] of SOLIDS) {
      expect(render(mesh(kind), { yaw: 30, pitch: 20, size: 80, color: '#888888', at: { x: 0, y: 0 } }).length).toBeGreaterThan(0);
      expect(toObj(mesh(kind))).toMatch(/^v [\s\S]*\nf \d/);
    }
  });
  it('gives a flat shape depth, keeping it on top', () => {
    const o = createObj('rect', { width: 100, height: 60, fill: '#4060c0' });
    const sides = extrude(o, 40)!;
    expect(sides.length).toBe(2);
    expect(Math.max(...sides.map((s) => s.x + s.width))).toBeGreaterThan(100);
    expect(extrude(createObj('text'), 40)).toBeNull();
  });
});
