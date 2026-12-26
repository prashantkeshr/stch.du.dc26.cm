// A few words for each step that can be undone.
import type { Doc, Obj } from './types';

export function describeStep(before: Doc, after: Doc): string {
  if (before.name !== after.name) return 'Renamed the project';
  if (before.pages.length !== after.pages.length) return after.pages.length > before.pages.length ? 'Added a page' : 'Removed a page';
  const i = after.pages.findIndex((p, n) => p !== before.pages[n]);
  if (i < 0) return 'Changed the project';
  const a = before.pages[i], b = after.pages[i];
  const many = (word: string, list: Obj[]) => `${word} ${list.length === 1 ? list[0].name : `${list.length} objects`}`;
  const added = Object.values(b.objects).filter((o) => !a.objects[o.id]);
  if (added.length) return many('Added', added);
  const removed = Object.values(a.objects).filter((o) => !b.objects[o.id]);
  if (removed.length) return many('Removed', removed);
  const changed = Object.values(b.objects).filter((o) => o !== a.objects[o.id]);
  if (!changed.length) return 'Changed the page';
  const only = (keys: (keyof Obj)[]) => changed.every((o) => (Object.keys(o) as (keyof Obj)[]).every((k) => keys.includes(k) || JSON.stringify(o[k]) === JSON.stringify(a.objects[o.id][k])));
  return many(only(['x', 'y']) ? 'Moved' : only(['x', 'y', 'width', 'height']) ? 'Resized' : only(['x', 'y', 'rotation']) ? 'Turned' : 'Changed', changed);
}
