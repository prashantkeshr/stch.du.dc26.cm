// Work that touches many texts or frames at once.
import * as cmd from '../store/commands';
import { createObj, textStyle } from './factory';
import { shiftRuns } from './runs';
import type { Obj, Page } from './types';

const pattern = (find: string, matchCase: boolean) => new RegExp(find.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), matchCase ? 'g' : 'gi');

export const findCount = (pages: Page[], find: string, matchCase: boolean) =>
  !find ? 0 : pages.flatMap((p) => Object.values(p.objects)).reduce((n, o) => n + (o.text?.content.match(pattern(find, matchCase))?.length ?? 0), 0);

export function replaceAll(page: Page, find: string, put: string, matchCase: boolean): Page {
  if (!find) return page;
  const changed = Object.values(page.objects).flatMap((o) => {
    if (!o.text || o.locked) return [];
    const content = o.text.content.replace(pattern(find, matchCase), () => put);
    return content === o.text.content ? [] : [[o.id, { ...o, text: { ...o.text, content, runs: shiftRuns(o.text.runs, o.text.content, content) } }] as const];
  });
  return changed.length ? { ...page, objects: { ...page.objects, ...Object.fromEntries(changed) } } : page;
}

/** Frames in reading order: rows from the top, then left to right. */
const framesOf = (page: Page) => page.order.map((i) => page.objects[i]).filter((o) => o.type === 'frame')
  .sort((a, b) => (Math.abs(a.y - b.y) > Math.min(a.height, b.height) / 2 ? a.y - b.y : a.x - b.x));
const tagged = (page: Page, tag: 'footer' | 'master') => Object.values(page.objects).filter((o) => o.meta?.[tag]).map((o) => o.id);

/** Writes the footer line, with a page number, along the bottom of every frame. */
export function stampFooter(page: Page, words: string, numbers: boolean): Page {
  let next = cmd.remove(page, tagged(page, 'footer'));
  framesOf(next).forEach((f, i) => {
    const content = [words, numbers ? String(i + 1) : ''].filter(Boolean).join('   ');
    if (!content) return;
    next = cmd.addObj(next, createObj('text', { name: 'Footer', x: f.x + 16, y: f.y + f.height - 28, width: f.width - 32, height: 18, fill: '#5b6075', meta: { footer: true }, text: textStyle({ content, size: 12, align: 'right' }) }), f.id);
  });
  return next;
}

/** Copies objects inside one frame to the same place on all the others. */
export function applyMaster(page: Page, ids: string[]): Page {
  let next = cmd.remove(page, tagged(page, 'master').filter((i) => !ids.includes(i)));
  const first = next.objects[ids[0]];
  const home = first?.parentId ? next.objects[first.parentId] : undefined;
  if (!home || home.type !== 'frame') return page;
  const sources: Obj[] = ids.map((i) => next.objects[i]).filter((o) => o && !o.children);
  for (const f of framesOf(next).filter((f) => f.id !== home.id))
    for (const o of sources) {
      const copy = cmd.cloneObjects([o], [o.id], f.x - home.x, f.y - home.y).objects[0];
      next = cmd.addObj(next, { ...copy, parentId: f.id, meta: { ...copy.meta, master: true } }, f.id);
    }
  return next;
}
