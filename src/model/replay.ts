// Replays how a board was built, in stacking order. The same frames are used for video export.
import type { Obj, Page } from './types';

export interface Step { id: string; delay: number; duration: number }

/** When each part appears. meta.timing on an object overrides its own delay and length. */
export function timeline(page: Page): { steps: Step[]; total: number } {
  let at = 0;
  const steps: Step[] = [];
  const walk = (ids: string[]) => ids.forEach((id) => {
    const o = page.objects[id];
    if (!o.visible) return;
    if (o.children && o.type === 'group') return walk(o.children);
    const t = (o.meta?.timing ?? {}) as { delay?: number; duration?: number };
    const duration = Math.max(50, Number(t.duration) || (o.points ? Math.min(1800, 120 + o.points.length * 12) : 400));
    const delay = Number.isFinite(t.delay) ? Math.max(0, t.delay!) : at;
    steps.push({ id, delay, duration });
    at = delay + duration;
    if (o.children) walk(o.children);
  });
  walk(page.order);
  return { steps, total: Math.max(0, ...steps.map((s) => s.delay + s.duration)) };
}

/** The page as it looks at a moment: strokes part drawn, other parts fading in. */
export function frameAt(page: Page, ms: number): Page {
  const changes: Record<string, Obj> = {};
  for (const { id, delay, duration } of timeline(page).steps) {
    const o = page.objects[id], k = (ms - delay) / duration;
    if (k >= 1) continue;
    if (k <= 0 && !(ms === 0 && delay === 0)) changes[id] = { ...o, visible: false };
    else if (o.type === 'path' && o.points) changes[id] = { ...o, points: o.points.slice(0, Math.max(1, Math.ceil(o.points.length * Math.max(0, k)))) };
    else if (k > 0) changes[id] = { ...o, opacity: o.opacity * k };
  }
  return { ...page, objects: { ...page.objects, ...changes } };
}
