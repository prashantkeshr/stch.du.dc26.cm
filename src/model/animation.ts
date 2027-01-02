// Frame-by-frame animation: every page is a frame.
import { uid } from './factory';
import type { Obj, Page } from './types';

/** Which page shows on each tick, repeating the ones that are held. */
export const frameList = (pages: Page[]) => pages.flatMap((p, i) => Array<number>(p.hold ?? 1).fill(i));

const mix = (a: number, b: number, t: number) => Math.round((a + (b - a) * t) * 1000) / 1000;

function between(a: Obj, b: Obj, t: number): Obj {
  const turn = ((((b.rotation - a.rotation) % 360) + 540) % 360) - 180;
  const out: Obj = { ...a, x: mix(a.x, b.x, t), y: mix(a.y, b.y, t), width: mix(a.width, b.width, t), height: mix(a.height, b.height, t), rotation: (a.rotation + turn * t + 360) % 360, opacity: mix(a.opacity, b.opacity, t) };
  // A redrawn outline with the same number of points bends from one shape into the other.
  if (a.points && b.points && a.points.length === b.points.length)
    out.points = a.points.map((p, i) => p.map((v, k) => mix(v, (b.points as number[][])[i][k] ?? v, t))) as Obj['points'];
  return out;
}

/** `count` new frames leading from one to the next. Objects are matched by identity, so the second should be a copy of the first, changed. */
export function tween(from: Page, to: Page, count: number): Page[] {
  return Array.from({ length: count }, (_, i) => {
    const t = (i + 1) / (count + 1);
    const objects = Object.fromEntries(Object.entries(from.objects).map(([id, o]) => [id, to.objects[id] ? between(o, to.objects[id], t) : o]));
    return { ...from, id: uid(), name: `${from.name} + ${i + 1}`, hold: undefined, comments: undefined, objects };
  });
}

/** The moments of a video to take as frames: `fps` a second, thinned so there are never more than `max`. */
export function sampleTimes(duration: number, fps = 8, max = 60): number[] {
  const count = Number.isFinite(duration) ? Math.max(1, Math.min(max, Math.ceil(duration * fps))) : 1;
  const step = Number.isFinite(duration) && duration * fps > max ? duration / max : 1 / fps;
  return Array.from({ length: count }, (_, i) => i * step);
}
