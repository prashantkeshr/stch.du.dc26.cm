import * as cmd from '../store/commands';
import { boundsOf, withDescendants } from './tree';
import type { Page } from './types';

/** A copy of a frame at another size, to the right of the original, with its content scaled to fit and centred. */
export function resizeCopy(page: Page, frameId: string, width: number, height: number, name: string): { page: Page; id: string } {
  const source = page.objects[frameId];
  const right = Math.max(...page.order.map((i) => { const b = boundsOf(page, i); return b.x + b.width; }));
  const c = cmd.cloneObjects(withDescendants(page, [frameId]), [frameId], right + 80 - source.x, 0);
  let next = cmd.insert(page, c.objects, c.roots);
  const id = c.roots[0];
  const copy = next.objects[id];
  const k = Math.min(width / copy.width, height / copy.height);
  const inside = { x: copy.x + (width - copy.width * k) / 2, y: copy.y + (height - copy.height * k) / 2, width: copy.width * k, height: copy.height * k };
  next = cmd.scaleTo(next, copy.children ?? [], copy, inside);
  // Words follow the scale even when the frame only grows one way.
  next = cmd.patch(next, withDescendants(next, copy.children ?? []).map((o) => o.id), (o) => {
    const before = c.objects.find((x) => x.id === o.id)!.text;
    return before && o.text ? { text: { ...o.text, size: Math.max(1, Math.round(before.size * k * 10) / 10) } } : {};
  });
  return { page: cmd.patch(next, [id], () => ({ width, height, name, layout: undefined })), id };
}
