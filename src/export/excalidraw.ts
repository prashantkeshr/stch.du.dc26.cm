// Reads Excalidraw drawings (.excalidraw) and shape libraries (.excalidrawlib) onto a new page.
import { createObj, createPage, textStyle } from '../model/factory';
import { safeColor } from '../model/validate';
import { selectionBounds } from '../model/tree';
import * as cmd from '../store/commands';
import type { Obj, Page } from '../model/types';

type Raw = Record<string, unknown>;
const n = (v: unknown, fallback = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);
const list = (v: unknown): Raw[] => (Array.isArray(v) ? (v.filter((x) => x && typeof x === 'object') as Raw[]) : []);

function object(e: Raw): Obj | null {
  if (e.isDeleted) return null;
  const x = n(e.x), y = n(e.y), width = Math.max(1, n(e.width, 1)), height = Math.max(1, n(e.height, 1));
  const ink = safeColor(e.strokeColor, null) ?? '#1e1e1e';
  const look: Partial<Obj> = {
    x, y, width, height,
    rotation: (n(e.angle) * 180) / Math.PI,
    opacity: n(e.opacity, 100) / 100,
    fill: e.backgroundColor === 'transparent' ? null : safeColor(e.backgroundColor, null),
    stroke: { color: ink, width: n(e.strokeWidth, 1), dash: e.strokeStyle === 'dashed' ? 'dashed' : e.strokeStyle === 'dotted' ? 'dotted' : 'solid' },
    rough: n(e.roughness) > 0 || undefined,
  };
  if (e.type === 'rectangle') return createObj('rect', { ...look, radius: e.roundness ? Math.min(16, width / 6, height / 6) : undefined });
  if (e.type === 'ellipse') return createObj('ellipse', look);
  if (e.type === 'diamond') return createObj('polygon', { ...look, sides: 4 });
  if (e.type === 'text' && typeof e.text === 'string') {
    return createObj('text', {
      ...look, rough: undefined, stroke: null, fill: ink,
      text: textStyle({ content: e.text.slice(0, 5000), size: n(e.fontSize, 20), font: 'Caveat Variable', align: e.textAlign === 'center' ? 'center' : e.textAlign === 'right' ? 'right' : 'left' }),
    });
  }
  if (e.type === 'line' || e.type === 'arrow' || e.type === 'freedraw') {
    const pts = (Array.isArray(e.points) ? e.points : []).slice(0, 5000).filter(Array.isArray).map((p) => [n((p as unknown[])[0]), n((p as unknown[])[1])]);
    if (pts.length < 2) return null;
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
    const left = Math.min(...xs), top = Math.min(...ys);
    const w = Math.max(...xs) - left || 1, h = Math.max(...ys) - top || 1;
    const points = pts.map((p) => [(p[0] - left) / w, (p[1] - top) / h]);
    const placed = { ...look, x: x + left, y: y + top, width: w, height: h, fill: null, rough: undefined };
    // A two-point arrow stays an arrow; anything longer is a stroke through all of its points.
    return pts.length === 2
      ? createObj(e.type === 'arrow' ? 'arrow' : 'line', { ...placed, points, rough: look.rough })
      : createObj('path', { ...placed, points: points.map((p) => [...p, 0.5]) });
  }
  return null;
}

export function fromExcalidraw(source: string): Page {
  let data: Raw;
  try { data = JSON.parse(source) as Raw; } catch { throw new Error('That file is not an Excalidraw drawing or library.'); }
  // Libraries: version 2 holds {elements} items, version 1 holds bare element lists.
  const library = list(data.libraryItems).length ? list(data.libraryItems).map((i) => list(i.elements))
    : Array.isArray(data.library) ? (data.library as unknown[]).map(list) : null;
  const sets = library ?? (data.type === 'excalidraw' ? [list(data.elements)] : []);
  let page = createPage('Excalidraw');
  let x = 0, y = 0, row = 0, count = 0;
  for (const elements of sets.slice(0, 200)) {
    let made = elements.map(object).filter((o): o is Obj => !!o).slice(0, 3000 - count);
    if (!made.length) continue;
    count += made.length;
    if (library) {
      let probe = createPage();
      for (const o of made) probe = cmd.addObj(probe, o);
      const b = selectionBounds(probe, probe.order)!;
      if (x && x + b.width > 1600) { x = 0; y += row + 40; row = 0; }
      made = made.map((o) => ({ ...o, x: o.x - b.x + x, y: o.y - b.y + y }));
      x += b.width + 40;
      row = Math.max(row, b.height);
    }
    for (const o of made) page = cmd.addObj(page, o);
    if (library && made.length > 1) page = cmd.group(page, made.map((o) => o.id)).page;
  }
  if (!count) throw new Error('No shapes were found. Choose an Excalidraw drawing or library file.');
  return page;
}
