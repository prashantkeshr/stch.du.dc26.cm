// Dark mode shows the open canvas as black, so near-black ink is shown light. Only the view changes, never the document.
import type { Obj, Page } from './types';

export const NIGHT_INK = '#f2f2f5';
const DARK = new Set(['#000', '#000000', '#1c1d21']);
const lift = (c: string) => (DARK.has(c.toLowerCase()) ? NIGHT_INK : c);

function night(o: Obj): Obj {
  if (o.type === 'text') return o.fill ? { ...o, fill: lift(o.fill) } : o;
  // A filled shape is its own light background.
  if (o.fill || o.gradient) return o;
  const stroke = o.stroke && { ...o.stroke, color: lift(o.stroke.color) };
  const text = o.text && { ...o.text, color: lift(o.text.color ?? '#1c1d21') };
  return { ...o, stroke, text };
}

const seen = new WeakMap<Page, Page>();
export function nightPage(page: Page): Page {
  let out = seen.get(page);
  if (out) return out;
  const onSheet = (o: Obj): boolean => {
    const parent = o.parentId ? page.objects[o.parentId] : undefined;
    return !!parent && ((parent.type === 'frame' && !!parent.fill) || onSheet(parent));
  };
  const objects = Object.fromEntries(Object.values(page.objects).map((o) => [o.id, onSheet(o) ? o : night(o)]));
  out = { ...page, objects };
  seen.set(page, out);
  return out;
}
