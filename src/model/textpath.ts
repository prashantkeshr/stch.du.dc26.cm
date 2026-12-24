// Text that follows a line. The line is stored on the text object, normalised to its box.
import { pathPoints, center, rotate, shapeVertices, corners } from './geometry';
import { flattenPaths, worldPaths } from './path';
import * as cmd from '../store/commands';
import type { Obj, Page, Point } from './types';

export interface Glyph { x: number; y: number; angle: number }

/** Where each character goes: its centre on the line and the line's direction there. */
export function glyphsAlong(line: Point[], widths: number[]): Glyph[] {
  const out: Glyph[] = [];
  let seg = 1, before = 0, at = 0;
  for (const w of widths) {
    const mid = at + w / 2;
    let len = 0;
    while (seg < line.length) {
      len = Math.hypot(line[seg].x - line[seg - 1].x, line[seg].y - line[seg - 1].y);
      if (before + len >= mid && len > 0) break;
      before += len;
      seg++;
    }
    if (seg >= line.length) break;
    const a = line[seg - 1], b = line[seg], t = (mid - before) / len;
    out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, angle: Math.atan2(b.y - a.y, b.x - a.x) });
    at += w;
  }
  return out;
}

export const curvePoints = (o: Obj): Point[] => (o.curve ?? []).map(([u, v]) => ({ x: o.x + u * o.width, y: o.y + v * o.height }));

export function outlineOf(o: Obj): Point[] | null {
  const turn = (pts: Point[]) => pts.map((p) => rotate(p, center(o), o.rotation));
  if (o.type === 'line' || o.type === 'arrow' || o.type === 'path' || o.type === 'connector') return turn(pathPoints(o));
  if (o.type === 'vector') return flattenPaths(worldPaths(o))[0] ?? null;
  if (o.type === 'ellipse') {
    const c = center(o);
    // Start at the left so the words run over the top.
    return turn(Array.from({ length: 73 }, (_, i) => {
      const a = Math.PI + (i * Math.PI * 2) / 72;
      return { x: c.x + (Math.cos(a) * o.width) / 2, y: c.y + (Math.sin(a) * o.height) / 2 };
    }));
  }
  if (o.type === 'rect' || o.type === 'polygon' || o.type === 'star') {
    const pts = turn(o.type === 'rect' ? corners(o) : shapeVertices(o));
    return [...pts, pts[0]];
  }
  return null;
}

/** Bends a text object along another object, which it replaces. */
export function textOnPath(page: Page, textId: string, pathId: string): Page | null {
  const text = page.objects[textId], along = page.objects[pathId];
  if (text?.type !== 'text' || !along) return null;
  const pts = outlineOf(along);
  if (!pts || pts.length < 2) return null;
  const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
  const x = Math.min(...xs), y = Math.min(...ys);
  const width = Math.max(1, Math.max(...xs) - x), height = Math.max(1, Math.max(...ys) - y);
  const curve = pts.map((p) => [(p.x - x) / width, (p.y - y) / height]);
  return cmd.remove(cmd.patch(page, [textId], () => ({ x, y, width, height, curve, rotation: 0 })), [pathId]);
}
