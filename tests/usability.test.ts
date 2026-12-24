import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { createDoc, createObj, textStyle } from '../src/model/factory';
import { spacingSnap } from '../src/model/spacing';
import { pasteStyle, styleOf } from '../src/model/style';
import { assignKey } from '../src/ui/keys';
import { backupAll, restoreBackup } from '../src/export/backup';
import { db, saveDoc } from '../src/storage/db';
import * as cmd from '../src/store/commands';

const box = (x: number, y = 0) => ({ x, y, width: 100, height: 50 });

describe('equal spacing', () => {
  it('repeats the gap already between two neighbours', () => {
    const r = spacingSnap(box(263), [box(0), box(130)], 6);
    expect(r.dx).toBe(-3);
    expect(r.marks.length).toBe(2);
  });
  it('centres between a neighbour on each side', () => {
    expect(spacingSnap(box(148), [box(0), box(300)], 6).dx).toBe(2);
  });
  it('ignores shapes that are not in the same row, and far misses', () => {
    expect(spacingSnap(box(261), [box(0, 500), box(130, 500)], 6).dx).toBe(0);
    expect(spacingSnap(box(300), [box(0), box(130)], 6)).toMatchObject({ dx: 0, marks: [] });
  });
  it('works vertically too', () => {
    expect(spacingSnap({ x: 0, y: 163, width: 100, height: 50 }, [box(0, 0), box(0, 80)], 6).dy).toBe(-3);
  });
});

describe('copy and paste style', () => {
  it('carries appearance but not geometry or wording', () => {
    const from = createObj('rect', { fill: '#ff0000', radius: 9, opacity: 0.5, x: 9, text: textStyle({ content: 'A', size: 30 }) });
    const to = createObj('rect', { id: 't', x: 100, text: textStyle({ content: 'B' }) });
    const out = pasteStyle(cmd.addObj(createDoc().pages[0], to), ['t'], styleOf(from)).objects.t;
    expect([out.fill, out.radius, out.opacity, out.x, out.text!.size, out.text!.content]).toEqual(['#ff0000', 9, 0.5, 100, 30, 'B']);
  });
  it('gives a line only the line colour', () => {
    const line = createObj('line', { id: 'l' });
    const out = pasteStyle(cmd.addObj(createDoc().pages[0], line), ['l'], styleOf(createObj('rect', { fill: '#00ff00' }))).objects.l;
    expect([out.fill, out.stroke!.color]).toEqual([null, '#2f4fe0']);
  });
});

describe('custom shortcuts', () => {
  const keys = { pencil: 'P', rect: 'R', text: 'T' };
  it('swaps when the key is already taken', () => expect(assignKey(keys, 'rect', 'p')).toEqual({ pencil: 'R', rect: 'P', text: 'T' }));
  it('refuses keys the editor needs', () => expect(assignKey(keys, 'rect', ' ')).toBe(keys));
});

describe('backup', () => {
  beforeEach(async () => { await Promise.all([db.projects.clear(), db.docs.clear(), db.assets.clear()]); });
  it('brings every project back', async () => {
    for (const name of ['One', 'Two']) {
      const doc = createDoc(name);
      doc.pages[0] = cmd.addObj(doc.pages[0], createObj('rect'));
      await saveDoc(doc, 0, 'thumb', 'Diagram');
    }
    const file = await backupAll();
    await Promise.all([db.projects.clear(), db.docs.clear()]);
    expect(await restoreBackup(file)).toEqual({ restored: 2, skipped: 0 });
    expect((await db.projects.toArray()).map((p) => [p.name, p.category]).sort()).toEqual([['One', 'Diagram'], ['Two', 'Diagram']]);
    // Restoring again must not overwrite or duplicate what is already there.
    expect(await restoreBackup(file)).toEqual({ restored: 0, skipped: 2 });
  });
  it('rejects other files', async () => {
    await expect(restoreBackup(new Blob(['nonsense']))).rejects.toThrow('backup');
  });
});
