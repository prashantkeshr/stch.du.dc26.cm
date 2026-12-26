// Turns the dark areas of a picture into outlines that can be edited as shapes.
import type { Point } from './types';

/** Distance of p from the line a–b. */
const off = (p: Point, a: Point, b: Point) => {
  const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy);
  return len ? Math.abs(dy * p.x - dx * p.y + b.x * a.y - b.y * a.x) / len : Math.hypot(p.x - a.x, p.y - a.y);
};

function thin(points: Point[], tolerance: number): Point[] {
  if (points.length < 3) return points;
  let worst = 0, at = 0;
  for (let i = 1; i < points.length - 1; i++) {
    const d = off(points[i], points[0], points[points.length - 1]);
    if (d > worst) { worst = d; at = i; }
  }
  return worst <= tolerance ? [points[0], points[points.length - 1]] : [...thin(points.slice(0, at + 1), tolerance).slice(0, -1), ...thin(points.slice(at), tolerance)];
}

/** Closed rings around every area darker than the threshold, holes included, biggest first. */
export function traceOutlines(img: { data: Uint8ClampedArray; width: number; height: number }, threshold: number, tolerance = 1.2): Point[][] {
  const { width: w, height: h, data } = img;
  const dark = (x: number, y: number) => {
    if (x < 0 || y < 0 || x >= w || y >= h) return false;
    const i = (y * w + x) * 4;
    return data[i + 3] > 127 && data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114 < threshold;
  };
  // Each edge between dark and light runs with the dark pixel on its right.
  const next = new Map<string, Point[]>();
  const edge = (x0: number, y0: number, x1: number, y1: number) => {
    const key = `${x0},${y0}`;
    next.set(key, [...(next.get(key) ?? []), { x: x1, y: y1 }]);
  };
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (!dark(x, y)) continue;
      if (!dark(x, y - 1)) edge(x, y, x + 1, y);
      if (!dark(x + 1, y)) edge(x + 1, y, x + 1, y + 1);
      if (!dark(x, y + 1)) edge(x + 1, y + 1, x, y + 1);
      if (!dark(x - 1, y)) edge(x, y + 1, x, y);
    }
  const rings: Point[][] = [];
  for (const [start, list] of next) {
    while (list.length) {
      const [sx, sy] = start.split(',').map(Number);
      const ring: Point[] = [{ x: sx, y: sy }];
      let p = list.pop()!;
      while (p.x !== sx || p.y !== sy) {
        ring.push(p);
        const out = next.get(`${p.x},${p.y}`)?.pop();
        if (!out) break;
        p = out;
      }
      if (ring.length >= 8) rings.push(ring);
    }
  }
  const area = (r: Point[]) => Math.abs(r.reduce((n, p, i) => { const q = r[(i + 1) % r.length]; return n + p.x * q.y - q.x * p.y; }, 0)) / 2;
  return rings.sort((a, b) => area(b) - area(a)).slice(0, 300).map((ring) => {
    // Split at the far point so both halves can be thinned as open lines.
    let far = 0;
    ring.forEach((p, i) => { if (Math.hypot(p.x - ring[0].x, p.y - ring[0].y) > Math.hypot(ring[far].x - ring[0].x, ring[far].y - ring[0].y)) far = i; });
    return [...thin(ring.slice(0, far + 1), tolerance).slice(0, -1), ...thin([...ring.slice(far), ring[0]], tolerance).slice(0, -1)];
  });
}
