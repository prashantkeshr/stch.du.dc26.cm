// Things done with pen strokes already on the page: reading them as text, and scribbling them out.
import { createObj, textStyle } from './factory';
import { recognize, type Ink, type Sample } from './handwriting';
import type { Obj, Page, Point } from './types';

const worldPoints = (o: Obj): Point[] => (o.points ?? []).map(([u, v]) => ({ x: o.x + u * o.width, y: o.y + v * o.height }));

/** Replaces the chosen strokes with one text object; rows of writing become lines. */
export function inkToText(page: Page, ids: string[], taught: Sample[] = []): { page: Page; id: string } | null {
  const strokes = ids.map((i) => page.objects[i]).filter((o) => o?.type === 'path' && o.points?.length && !o.highlight && !o.locked);
  if (!strokes.length) return null;
  const rows: { top: number; bottom: number; strokes: Obj[] }[] = [];
  // Strokes that overlap from top to bottom belong to the same row of writing.
  for (const o of [...strokes].sort((a, b) => a.y - b.y)) {
    const row = rows[rows.length - 1], bottom = o.y + Math.max(o.height, 12);
    if (row && o.y <= row.bottom) { row.strokes.push(o); row.bottom = Math.max(row.bottom, bottom); }
    else rows.push({ top: o.y, bottom, strokes: [o] });
  }
  const content = rows.map((row) => {
    // Drawing order, so that the reader sees strokes as they were made.
    const ink: Ink[] = row.strokes.sort((a, b) => page.order.indexOf(a.id) - page.order.indexOf(b.id)).map(worldPoints);
    return recognize(ink, 'lower', taught).text;
  }).join('\n');
  const left = Math.min(...strokes.map((o) => o.x)), right = Math.max(...strokes.map((o) => o.x + o.width));
  const size = Math.max(12, Math.min(96, Math.round((rows.reduce((n, r) => n + r.bottom - r.top, 0) / rows.length) * 0.7)));
  const text = createObj('text', {
    name: content.slice(0, 40), x: left, y: rows[0].top, width: Math.max(right - left + size, size * 4), height: size * 1.3 * rows.length,
    parentId: strokes[0].parentId, fill: strokes[0].stroke?.color ?? '#1c1d21', stroke: null, text: textStyle({ content, size }),
  });
  const gone = new Set(strokes.map((o) => o.id));
  const objects = Object.fromEntries(Object.entries(page.objects).filter(([i]) => !gone.has(i)));
  objects[text.id] = text;
  const swap = (list: string[]) => list.filter((i) => !gone.has(i));
  if (text.parentId) objects[text.parentId] = { ...objects[text.parentId], children: [...swap(objects[text.parentId].children!), text.id] };
  return { page: { ...page, objects, order: text.parentId ? swap(page.order) : [...swap(page.order), text.id] }, id: text.id };
}

/** A tight back-and-forth: the pen turns round sideways at least five times. */
export function isScribble(points: Point[]): boolean {
  if (points.length < 6) return false;
  const width = Math.max(...points.map((p) => p.x)) - Math.min(...points.map((p) => p.x));
  let turns = 0, heading = 0, from = points[0].x, far = points[0].x;
  for (const p of points) {
    if (heading >= 0 && p.x > far) { far = p.x; heading = 1; }
    else if (heading <= 0 && p.x < far) { far = p.x; heading = -1; }
    else if (Math.abs(p.x - far) > width * 0.3 && Math.abs(far - from) > width * 0.3) { turns++; heading = -heading; from = far; far = p.x; }
  }
  return turns >= 5;
}

/** Drawn strokes lying mostly under the scribble. */
export function scratchedOut(page: Page, scribble: Point[], skip: string[] = []): string[] {
  const xs = scribble.map((p) => p.x), ys = scribble.map((p) => p.y);
  const l = Math.min(...xs) - 6, r = Math.max(...xs) + 6, t = Math.min(...ys) - 6, b = Math.max(...ys) + 6;
  return Object.values(page.objects).filter((o) => {
    if (o.type !== 'path' || o.locked || !o.visible || skip.includes(o.id)) return false;
    const p = worldPoints(o);
    return p.filter((q) => q.x >= l && q.x <= r && q.y >= t && q.y <= b).length > p.length * 0.6;
  }).map((o) => o.id);
}
