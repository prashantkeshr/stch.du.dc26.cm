// A hand-drawn look: each edge is drawn twice with a little wobble, the same way every time for one object.
import type { Point } from './types';

function random(seed: string) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
}

export function roughPath(line: Point[], seed: string, wobble = 2): string {
  const rnd = random(seed);
  const n = (v: number) => +v.toFixed(2);
  const jitter = (p: Point, by: number) => `${n(p.x + (rnd() - 0.5) * by)} ${n(p.y + (rnd() - 0.5) * by)}`;
  let d = '';
  for (let pass = 0; pass < 2; pass++)
    for (let i = 1; i < line.length; i++) {
      const a = line[i - 1], b = line[i];
      const len = Math.hypot(b.x - a.x, b.y - a.y);
      if (!len) continue;
      // Short pieces of a curve need less shake than a long straight edge.
      const by = Math.min(wobble * 2, len * 0.12);
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      d += `M${jitter(a, by)}Q${jitter(mid, by * 1.6)} ${jitter(b, by)}`;
    }
  return d;
}
