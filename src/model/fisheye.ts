// A fisheye (five-point) guide: straight edges bend toward the rim of a circle.
import type { Point } from './types';

export function fisheyeLines(radius: number, each: number): Point[][] {
  const steps = 24, lines: Point[][] = [];
  for (let i = 0; i < each; i++) {
    const lean = Math.sin((i / (each - 1) - 0.5) * Math.PI);
    const curve = Array.from({ length: steps + 1 }, (_, k) => {
      const t = (k / steps - 0.5) * Math.PI;
      return { x: radius * lean * Math.cos(t), y: radius * Math.sin(t) };
    });
    lines.push(curve, curve.map((p) => ({ x: p.y, y: p.x })));
  }
  return lines;
}
