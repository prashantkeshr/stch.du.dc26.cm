// A recorded change to one object that can be repeated on others.
import { createObj, uid } from './factory';
import { validateDoc } from './validate';
import type { Obj } from './types';

const KEYS = ['fill', 'stroke', 'opacity', 'radius', 'shadow', 'shadowStyle', 'innerShadow', 'gradient', 'fill2', 'stroke2'] as const;
export interface Action { name: string; set: Partial<Obj>; dx: number; dy: number; sx: number; sy: number; turn: number }

export function recordAction(name: string, before: Obj, after: Obj): Action | null {
  const set = Object.fromEntries(KEYS.filter((k) => JSON.stringify(before[k]) !== JSON.stringify(after[k])).map((k) => [k, after[k] ?? null])) as Partial<Obj>;
  const made = { name, set, dx: after.x - before.x, dy: after.y - before.y, sx: before.width ? after.width / before.width : 1, sy: before.height ? after.height / before.height : 1, turn: after.rotation - before.rotation };
  return Object.keys(set).length || made.dx || made.dy || made.sx !== 1 || made.sy !== 1 || made.turn ? made : null;
}

export function applyAction(o: Obj, a: Action): Obj {
  const set = Object.fromEntries(Object.entries(a.set).map(([k, v]) => [k, v ?? undefined]));
  return { ...o, ...set, ...(a.set.stroke === null ? { stroke: null } : {}), ...(a.set.fill === null ? { fill: null } : {}), x: o.x + a.dx, y: o.y + a.dy, width: o.width * a.sx, height: o.height * a.sy, rotation: (o.rotation + a.turn) % 360 };
}

/** Saved or imported actions are untrusted: values go through the same checks as a project file. */
export function cleanAction(raw: unknown): Action | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const num = (v: unknown, or: number, min: number, max: number) => (typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max ? v : or);
  const given = (r.set && typeof r.set === 'object' ? r.set : {}) as Record<string, unknown>;
  const dummy = { ...createObj('rect'), ...Object.fromEntries(KEYS.filter((k) => k in given).map((k) => [k, given[k]])), id: uid() };
  const clean = validateDoc({ pages: [{ id: uid(), objects: { [dummy.id]: dummy }, order: [dummy.id] }] }).pages[0].objects[dummy.id];
  const set = Object.fromEntries(KEYS.filter((k) => k in given).map((k) => [k, clean[k] ?? null])) as Partial<Obj>;
  return { name: typeof r.name === 'string' ? r.name.slice(0, 40) : 'Action', set, dx: num(r.dx, 0, -1e5, 1e5), dy: num(r.dy, 0, -1e5, 1e5), sx: num(r.sx, 1, 0.01, 100), sy: num(r.sy, 1, 0.01, 100), turn: num(r.turn, 0, -360, 360) };
}
