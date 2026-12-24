import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { createDoc, createObj, textStyle } from '../src/model/factory';
import { hitObj, objBounds, simplify } from '../src/model/geometry';
import { boundsOf, hitTest } from '../src/model/tree';
import { safeColor, validateDoc } from '../src/model/validate';
import * as cmd from '../src/store/commands';
import { useEditor } from '../src/store/editor';
import { layoutText } from '../src/render/text';
import { toSvg } from '../src/export/svg';
import { sniffImage } from '../src/storage/assets';
import { ConflictError, deleteProject, duplicateProject, loadDoc, saveDoc } from '../src/storage/db';
import { slugTag, toMedia } from '../src/media/senses';

const rect = (x: number, y: number, over = {}) => createObj('rect', { x, y, width: 100, height: 50, ...over });
const pageWith = (...objs: ReturnType<typeof rect>[]) => objs.reduce((p, o) => cmd.addObj(p, o), createDoc().pages[0]);
const measure = (s: string) => s.length * 10;

describe('geometry and hit testing', () => {
  it('computes rotated bounds', () => {
    const b = objBounds(rect(0, 0, { rotation: 90 }));
    expect([b.x, b.y, b.width, b.height].map(Math.round)).toEqual([25, -25, 50, 100]);
  });
  it('hits lines near the stroke only', () => {
    const l = createObj('line', { x: 0, y: 0, width: 100, height: 100 });
    expect(hitObj(l, { x: 50, y: 51 }, 3)).toBe(true);
    expect(hitObj(l, { x: 90, y: 10 }, 3)).toBe(false);
  });
  it('simplifies a straight stroke to its ends', () => {
    expect(simplify([[0, 0], [5, 0.01], [10, 0]], 0.5)).toEqual([[0, 0], [10, 0]]);
  });
});

describe('commands', () => {
  const a = rect(0, 0), b = rect(200, 100), c = rect(500, 0);
  it('groups, picks the group, and ungroups back', () => {
    const g = cmd.group(pageWith(a, b, c), [a.id, b.id]);
    expect(g.page.order).toEqual([g.id, c.id]);
    expect(boundsOf(g.page, g.id!)).toEqual({ x: 0, y: 0, width: 300, height: 150 });
    expect(hitTest(g.page, { x: 10, y: 10 }, 1)).toBe(g.id);
    expect(hitTest(g.page, { x: 10, y: 10 }, 1, g.id)).toBe(a.id);
    expect(cmd.ungroup(g.page, [g.id!]).page.order).toEqual([a.id, b.id, c.id]);
  });
  it('removing every child removes the empty group', () => {
    const g = cmd.group(pageWith(a, b), [a.id, b.id]);
    expect(Object.keys(cmd.remove(g.page, [a.id, b.id]).objects)).toEqual([]);
  });
  it('duplicates deeply with new ids', () => {
    const g = cmd.group(pageWith(a, b), [a.id, b.id]);
    const d = cmd.duplicate(g.page, [g.id!]);
    expect(Object.keys(d.page.objects)).toHaveLength(6);
    expect(d.page.objects[d.ids[0]].children).not.toContain(a.id);
  });
  it('aligns and distributes', () => {
    const p = cmd.align(pageWith(a, b, c), [a.id, b.id, c.id], 'top');
    expect(p.objects[b.id].y).toBe(0);
    const q = cmd.distribute(p, [a.id, b.id, c.id], 'x');
    expect(q.objects[b.id].x).toBe(250);
  });
  it('reorders z and refuses to reparent into itself', () => {
    const p = pageWith(a, b, c);
    expect(cmd.reorder(p, [a.id], 'front').order).toEqual([b.id, c.id, a.id]);
    expect(cmd.reorder(p, [c.id], 'backward').order).toEqual([a.id, c.id, b.id]);
    const g = cmd.group(p, [a.id, b.id]);
    expect(cmd.reparent(g.page, g.id!, g.id, 0)).toBe(g.page);
  });
});

describe('undo and redo', () => {
  beforeEach(() => useEditor.getState().open(createDoc()));
  const s = () => useEditor.getState();
  it('records one step per gesture and can cancel', () => {
    const o = rect(0, 0);
    s().commit((p) => cmd.addObj(p, o));
    s().begin();
    for (let i = 1; i <= 20; i++) s().preview((p) => cmd.move(p, [o.id], i, 0));
    s().end();
    expect(s().page().objects[o.id].x).toBe(20);
    expect(s().past).toHaveLength(2);
    s().undo();
    expect(s().page().objects[o.id].x).toBe(0);
    s().redo();
    expect(s().page().objects[o.id].x).toBe(20);
    s().begin();
    s().preview((p) => cmd.remove(p, [o.id]));
    s().cancel();
    expect(s().page().objects[o.id]).toBeDefined();
  });
});

describe('project data', () => {
  it('round-trips and keeps unknown object types', () => {
    const doc = createDoc('A');
    const alien = { ...rect(1, 2), type: 'hologram', extra: 7 } as never;
    doc.pages[0] = cmd.addObj(doc.pages[0], alien);
    const back = validateDoc(JSON.parse(JSON.stringify(doc)));
    const o = Object.values(back.pages[0].objects)[0] as unknown as { type: string; extra: number };
    expect([o.type, o.extra]).toEqual(['hologram', 7]);
  });
  it('repairs cycles, orphans and hostile values', () => {
    const bad = { pages: [{ id: 'p', order: ['g'], objects: {
      g: { type: 'group', children: ['g', 'r', 'ghost'] },
      r: { type: 'rect', x: 'NaN', fill: 'url(javascript:1)' },
      orphan: { type: 'rect' },
    } }] };
    const page = validateDoc(bad).pages[0];
    expect(page.objects.g.children).toEqual(['r']);
    expect(page.order).toEqual(['g', 'orphan']);
    expect(page.objects.r.x).toBe(0);
    expect(page.objects.r.fill).toBe('#dfe4fb');
    expect(safeColor('#fff" onload="x', '#000000')).toBe('#000000');
  });
  it('rejects foreign and newer files', () => {
    expect(() => validateDoc({})).toThrow();
    expect(() => validateDoc({ schema: 99, pages: [{}] })).toThrow(/newer/);
  });
  it('saves, detects conflicts, duplicates and deletes', async () => {
    const doc = createDoc('Saved');
    const rev = await saveDoc(doc, 0);
    expect((await loadDoc(doc.id))?.doc.name).toBe('Saved');
    await saveDoc(doc, rev);
    await expect(saveDoc(doc, rev)).rejects.toBeInstanceOf(ConflictError);
    const copy = await duplicateProject(doc.id);
    expect((await loadDoc(copy!))?.doc.name).toBe('Saved copy');
    await deleteProject(doc.id);
    expect(await loadDoc(doc.id)).toBeNull();
  });
});

describe('text and export', () => {
  it('wraps words, long words and lists', () => {
    expect(layoutText(textStyle({ content: 'one two three' }), 70, measure)).toEqual(['one two', 'three']);
    expect(layoutText(textStyle({ content: 'abcdefghij' }), 40, measure)).toEqual(['abcd', 'efgh', 'ij']);
    expect(layoutText(textStyle({ content: 'a\nb', list: 'number' }), 500, measure)).toEqual(['1.  a', '2.  b']);
  });
  it('escapes text and skips hidden objects in SVG', () => {
    const t = createObj('text', { x: 0, y: 0, width: 500, height: 30, text: textStyle({ content: '<script>&' }) });
    const hidden = rect(0, 0, { visible: false, fill: '#123456' });
    const page = pageWith(t, hidden);
    const svg = toSvg(page, { box: { x: 0, y: 0, width: 10, height: 10 }, ids: page.order, background: null, images: {}, measure: () => measure });
    expect(svg).not.toContain('<script>');
    expect(svg).toContain('&#60;script&#62;&#38;');
    expect(svg).not.toContain('#123456');
  });
});

describe('media', () => {
  it('sniffs image bytes', () => {
    expect(sniffImage(new Uint8Array([0x89, 0x50, 0x4e, 0x47]))).toBe('image/png');
    expect(sniffImage(new TextEncoder().encode('<svg xmlns="x">'))).toBe('image/svg+xml');
    expect(sniffImage(new TextEncoder().encode('<html>'))).toBeNull();
  });
  it('maps Senses records and refuses other hosts', () => {
    const m = toMedia({ id: 'px-1', type: 'vector', title: 'Leaf — Free Vector', thumbnail: 'https://cdn.pixabay.com/a_150.png', creatorName: 'Ann' });
    expect(m).toMatchObject({ title: 'Leaf', thumb: 'https://cdn.pixabay.com/a_640.png', creator: 'Ann' });
    expect(toMedia({ type: 'photo', thumbnail: 'https://evil.example/a_150.png' })).toBeNull();
    expect(slugTag('  Blue Sky! ')).toBe('blue-sky');
  });
});
