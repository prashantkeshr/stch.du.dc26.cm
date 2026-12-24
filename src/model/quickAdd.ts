// "Add the next one": a matching empty shape beside this one, already connected.
import * as cmd from '../store/commands';
import { createObj, uid } from './factory';
import { intersects, objBounds } from './geometry';
import type { Obj, Page, Side } from './types';

const GAP = 64;
const OPPOSITE = { t: 'b', r: 'l', b: 't', l: 'r' } as const;
export type Direction = Exclude<Side, 'auto'>;

export const canQuickAdd = (o: Obj) =>
  ['rect', 'ellipse', 'polygon', 'star', 'vector'].includes(o.type) && !o.locked && !o.sourceId && !o.component;

export function quickAdd(page: Page, id: string, side: Direction): { page: Page; id: string } | null {
  const from = page.objects[id];
  if (!from || !canQuickAdd(from)) return null;
  const { text: _text, meta: _meta, ...style } = from;
  const count = Object.values(page.objects).filter((o) => o.type === from.type).length + 1;
  const bounds = objBounds(from);
  const sideways = side === 'l' || side === 'r';
  const sign = side === 'r' || side === 'b' ? 1 : -1;
  const made: Obj = {
    ...style,
    id: uid(),
    name: `${from.name.replace(/ \d+$/, '')} ${count}`,
    x: from.x + (sideways ? sign * (bounds.width + GAP) : 0),
    y: from.y + (sideways ? 0 : sign * (bounds.height + GAP)),
  };
  // Step across until the new shape has room to itself.
  const others = Object.values(page.objects).filter((o) => !o.conn && !o.children && o.visible);
  for (let i = 0; i < 50 && others.some((o) => intersects(objBounds(o), objBounds({ ...made }))); i++) {
    if (sideways) made.y += bounds.height + 24;
    else made.x += bounds.width + 24;
  }
  const link = createObj('connector', {
    conn: {
      a: { id, side, x: 0, y: 0 }, b: { id: made.id, side: OPPOSITE[side], x: 0, y: 0 },
      route: 'elbow', startHead: 'none', endHead: 'arrow',
    },
  });
  return { page: cmd.addObj(cmd.addObj(page, made, from.parentId), link, from.parentId), id: made.id };
}
