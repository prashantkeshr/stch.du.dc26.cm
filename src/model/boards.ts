// Containers that fold, sticky-note tidying, and shapes a person saves for reuse.
import * as cmd from '../store/commands';
import { createDoc } from './factory';
import { selectionBounds, topLevel, withDescendants } from './tree';
import type { Obj, Page, Point } from './types';
import { validateDoc } from './validate';

const HEADER = 36;

export function toggleCollapse(page: Page, frameId: string): Page {
  const frame = page.objects[frameId];
  const folded = frame.meta?.folded as { height: number; hid: string[] } | undefined;
  if (folded) {
    const next = cmd.patch(page, folded.hid.filter((i) => page.objects[i]), () => ({ visible: true }));
    return cmd.patch(next, [frameId], (o) => ({ height: folded.height, meta: { ...o.meta, folded: undefined } }));
  }
  const hid = (frame.children ?? []).filter((i) => page.objects[i].visible);
  return cmd.patch(cmd.patch(page, hid, () => ({ visible: false })), [frameId], (o) => ({ height: HEADER, meta: { ...o.meta, folded: { height: o.height, hid } } }));
}

/** One column per note colour, in the order the colours first appear. */
export function groupNotes(page: Page, ids: string[]): Page {
  const notes = ids.map((i) => page.objects[i]).filter((o) => o && o.type === 'rect');
  if (notes.length < 2) return page;
  const left = Math.min(...notes.map((o) => o.x)), top = Math.min(...notes.map((o) => o.y));
  const columns = new Map<string, Obj[]>();
  for (const o of notes) columns.set(o.fill ?? '', [...(columns.get(o.fill ?? '') ?? []), o]);
  let next = page, x = left;
  for (const column of columns.values()) {
    let y = top;
    for (const o of column) {
      next = cmd.move(next, [o.id], x - o.x, y - o.y);
      y += o.height + 16;
    }
    x += Math.max(...column.map((o) => o.width)) + 32;
  }
  return next;
}

export interface SavedShape { name: string; objects: Obj[]; roots: string[] }

export function takeShape(page: Page, ids: string[], name: string): SavedShape | null {
  const roots = topLevel(page, ids);
  const b = selectionBounds(page, roots);
  if (!b) return null;
  // Pictures and attachments stay out: their files belong to one project.
  const objects = withDescendants(page, roots).filter((o) => !o.assetId);
  if (!objects.length) return null;
  const c = cmd.cloneObjects(objects, roots, -(b.x + b.width / 2), -(b.y + b.height / 2));
  return { name: name.slice(0, 40), objects: c.objects, roots: c.roots };
}

export function placeShape(page: Page, item: SavedShape, at: Point): { page: Page; ids: string[] } {
  // What comes out of storage is checked like any imported file.
  const doc = createDoc('shape');
  const checked = validateDoc({ ...doc, pages: [{ ...doc.pages[0], objects: Object.fromEntries(item.objects.map((o) => [o.id, o])), order: item.roots }] }).pages[0];
  const c = cmd.cloneObjects(withDescendants(checked, checked.order), checked.order, at.x, at.y);
  return { page: cmd.insert(page, c.objects, c.roots), ids: c.roots };
}
