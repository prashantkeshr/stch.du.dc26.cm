// Words and keyboard order for people who do not use a pointer or cannot see the canvas.
import type { Page } from './types';

const reachable = (page: Page) => page.order.filter((i) => page.objects[i] && page.objects[i].visible && !page.objects[i].locked);

/** The next selectable object in layer order, or null past either end so focus can move on. */
export function nextObject(page: Page, current: string | null, step: 1 | -1): string | null {
  const ids = reachable(page);
  const at = current ? ids.indexOf(current) : -1;
  if (at < 0) return ids[step > 0 ? 0 : ids.length - 1] ?? null;
  return ids[at + step] ?? null;
}

export function describeSelection(page: Page, ids: string[]): string {
  if (!ids.length) return 'Nothing selected.';
  if (ids.length > 1) return `${ids.length} objects selected.`;
  const o = page.objects[ids[0]];
  if (!o) return 'Nothing selected.';
  const at = page.order.indexOf(o.id);
  const place = at >= 0 ? `, ${at + 1} of ${page.order.length}` : '';
  const words = o.text?.content.trim();
  const turned = Math.round(o.rotation) ? `, turned ${Math.round(o.rotation)} degrees` : '';
  return `${o.name}, ${o.type}${place}. At ${Math.round(o.x)}, ${Math.round(o.y)}, ${Math.round(o.width)} by ${Math.round(o.height)}${turned}.${words ? ` Says: ${words.slice(0, 120)}` : ''}`;
}
