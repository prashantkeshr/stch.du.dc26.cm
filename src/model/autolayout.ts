// Auto layout on frames: children are stacked in a row or column, in the order they already read.
import * as cmd from '../store/commands';
import type { Obj, Page } from './types';

export function applyAutoLayout(page: Page): Page {
  const depth = (o: Obj): number => (o.parentId && page.objects[o.parentId] ? 1 + depth(page.objects[o.parentId]) : 0);
  // Inner frames first, so an outer frame measures their settled size.
  const frames = Object.values(page.objects).filter((o) => o.type === 'frame' && o.layout).sort((a, b) => depth(b) - depth(a));
  let next = page;
  for (const { id } of frames) {
    const f = next.objects[id];
    const { direction, gap, padding, align, hug } = f.layout!;
    const row = direction === 'row';
    const along = (o: Obj) => (row ? o.x : o.y), main = (o: Obj) => (row ? o.width : o.height), cross = (o: Obj) => (row ? o.height : o.width);
    const kids = (f.children ?? []).map((c) => next.objects[c]).filter((o) => o?.visible && !o.conn)
      .sort((a, b) => along(a) + main(a) / 2 - (along(b) + main(b) / 2));
    if (!kids.length) continue;
    const content = kids.reduce((s, o) => s + main(o) + gap, -gap);
    const widest = Math.max(...kids.map(cross));
    const size = hug
      ? { width: (row ? content : widest) + padding * 2, height: (row ? widest : content) + padding * 2 }
      : { width: f.width, height: f.height };
    if (size.width !== f.width || size.height !== f.height) next = cmd.patch(next, [id], () => size);
    const space = (row ? size.height : size.width) - padding * 2;
    let at = (row ? f.x : f.y) + padding;
    for (const o of kids) {
      const offset = align === 'start' ? 0 : align === 'center' ? (space - cross(o)) / 2 : space - cross(o);
      const side = (row ? f.y : f.x) + padding + offset;
      const dx = (row ? at : side) - o.x, dy = (row ? side : at) - o.y;
      if (Math.abs(dx) > 0.001 || Math.abs(dy) > 0.001) next = cmd.move(next, [o.id], dx, dy);
      at += main(o) + gap;
    }
  }
  return next;
}
