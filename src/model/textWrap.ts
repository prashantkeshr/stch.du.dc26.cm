import { boundsOf, descendants } from './tree';
import type { Obj, Page } from './types';

export interface Hole { x: number; y: number; width: number; height: number }

const GAP = 8;

/** The places in a text box taken up by what is drawn above it, measured from the box's corner. */
export function holesFor(page: Page, id: string): Hole[] {
  const text = page.objects[id];
  if (!text?.text?.wrapAround || text.rotation) return [];
  const own = new Set(descendants(page, id).map((o) => o.id));
  return page.order.slice(page.order.indexOf(id) + 1).flatMap((other) => {
    const o = page.objects[other];
    if (!o.visible || o.type === 'group' || o.type === 'frame' || own.has(other)) return [];
    const b = boundsOf(page, other);
    const left = b.x - GAP, top = b.y - GAP, right = b.x + b.width + GAP, bottom = b.y + b.height + GAP;
    if (right <= text.x || left >= text.x + text.width || bottom <= text.y || top >= text.y + text.height) return [];
    return [{ x: left - text.x, y: top - text.y, width: right - left, height: bottom - top }];
  });
}

/** The object as it is to be drawn: text told where it must not go. */
export function wrapped(page: Page, o: Obj): Obj {
  if (!o.text?.wrapAround) return o;
  const holes = holesFor(page, o.id);
  return holes.length ? { ...o, text: { ...o.text, valign: undefined, holes } } : o;
}
