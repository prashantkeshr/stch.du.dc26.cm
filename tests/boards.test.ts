import { describe, expect, it } from 'vitest';
import { fromDrawioPages } from '../src/export/drawio';
import { groupNotes, placeShape, takeShape, toggleCollapse } from '../src/model/boards';
import { createObj, createPage, textStyle } from '../src/model/factory';
import * as cmd from '../src/store/commands';

const note = (x: number, content: string, fill: string) => createObj('rect', { name: 'Sticky note', x, y: x, width: 100, height: 100, fill, text: textStyle({ content }) });

describe('workshop and diagram boards', () => {
  it('folds a container away and brings back only what it hid', () => {
    const frame = createObj('frame', { x: 0, y: 0, width: 300, height: 200, children: [] });
    const a = createObj('rect', { x: 10, y: 50, width: 20, height: 20 });
    const hidden = createObj('rect', { x: 40, y: 50, width: 20, height: 20, visible: false });
    let page = cmd.addObj(createPage(), frame);
    for (const o of [a, hidden]) page = cmd.addObj(page, o, frame.id);
    const closed = toggleCollapse(page, frame.id);
    expect(closed.objects[frame.id].height).toBe(36);
    expect(closed.objects[a.id].visible).toBe(false);
    const open = toggleCollapse(closed, frame.id);
    expect(open.objects[frame.id].height).toBe(200);
    expect(open.objects[a.id].visible).toBe(true);
    expect(open.objects[hidden.id].visible).toBe(false);
  });

  it('lines sticky notes up in a column per colour', () => {
    let page = createPage();
    const notes = [note(0, 'a', '#ffff00'), note(50, 'b', '#00ffff'), note(400, 'c', '#ffff00')];
    for (const n of notes) page = cmd.addObj(page, n);
    const next = groupNotes(page, notes.map((n) => n.id));
    const [a, b, c] = notes.map((n) => next.objects[n.id]);
    expect(a.x).toBe(c.x);
    expect(b.x).not.toBe(a.x);
    expect(c.y).toBeGreaterThan(a.y);
  });

  it('saves a selection as a shape and places fresh copies of it', () => {
    const box = createObj('rect', { x: 100, y: 100, width: 40, height: 20 });
    const page = cmd.addObj(createPage(), box);
    const item = takeShape(page, [box.id], 'Mine')!;
    const placed = placeShape(createPage(), JSON.parse(JSON.stringify(item)), { x: 500, y: 500 });
    const copy = placed.page.objects[placed.ids[0]];
    expect(copy.id).not.toBe(box.id);
    expect([copy.x, copy.y]).toEqual([480, 490]);
  });

  it('reads every page of a draw.io file', () => {
    const one = (name: string) => `<diagram name="${name}"><mxGraphModel><root><mxCell id="0"/><mxCell id="1" parent="0"/><mxCell id="2" parent="1" vertex="1" value="${name}"><mxGeometry x="0" y="0" width="80" height="40" as="geometry"/></mxCell></root></mxGraphModel></diagram>`;
    const pages = fromDrawioPages(`<mxfile>${one('First')}${one('Second')}</mxfile>`);
    expect(pages.map((p) => p.name)).toEqual(['First', 'Second']);
  });
});
