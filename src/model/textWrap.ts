import { boundsOf, descendants } from './tree';
import type { Obj, Page } from './types';

export interface Hole { x: number; y: number; width: number; height: number }

const GAP = 8;

/** The places in a text box taken up by what is drawn above it, measured from the box's corner. */
export function holesFor(page: Page, id: string): Hole[] {
  const text = page.objects[id];
  if (!text?.text?.wrapAround) return [];
  // Things are measured as the box sees them: turned back by the box's own angle about its middle.
  const a = (-text.rotation * Math.PI) / 180, cos = Math.cos(a), sin = Math.sin(a);
  const cx = text.x + text.width / 2, cy = text.y + text.height / 2;
  const asSeen = (b: { x: number; y: number; width: number; height: number }) => {
    if (!text.rotation) return b;
    const xs: number[] = [], ys: number[] = [];
    for (const [x, y] of [[b.x, b.y], [b.x + b.width, b.y], [b.x, b.y + b.height], [b.x + b.width, b.y + b.height]]) {
      xs.push(cx + (x - cx) * cos - (y - cy) * sin);
      ys.push(cy + (x - cx) * sin + (y - cy) * cos);
    }
    const round = (v: number) => Math.round(v * 100) / 100;
    return { x: round(Math.min(...xs)), y: round(Math.min(...ys)), width: round(Math.max(...xs) - Math.min(...xs)), height: round(Math.max(...ys) - Math.min(...ys)) };
  };
  const own = new Set(descendants(page, id).map((o) => o.id));
  return page.order.slice(page.order.indexOf(id) + 1).flatMap((other) => {
    const o = page.objects[other];
    if (!o.visible || o.type === 'group' || o.type === 'frame' || own.has(other)) return [];
    const b = asSeen(boundsOf(page, other));
    const left = b.x - GAP, top = b.y - GAP, right = b.x + b.width + GAP, bottom = b.y + b.height + GAP;
    if (right <= text.x || left >= text.x + text.width || bottom <= text.y || top >= text.y + text.height) return [];
    return [{ x: left - text.x, y: top - text.y, width: right - left, height: bottom - top }];
  });
}

/** The object as it is to be drawn: text told where it must not go. */
export function wrapped(page: Page, o: Obj): Obj {
  if (!o.text?.wrapAround) return o;
  const holes = holesFor(page, o.id);
  return holes.length ? { ...o, text: { ...o.text, valign: undefined, holes, boxHeight: o.height } } : o;
}
