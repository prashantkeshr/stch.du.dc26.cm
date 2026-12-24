import { describe, expect, it } from 'vitest';
import { createDoc, createObj, createPage } from '../src/model/factory';
import { cellAt, cellBoxes, parseRows, resizeTable, setCell, tableObject } from '../src/model/table';
import { roughPath } from '../src/model/rough';
import { LIBRARY } from '../src/model/library';
import { SHAPE_DEFS, shapePath } from '../src/model/shapes';
import { validateDoc } from '../src/model/validate';
import { toSvg } from '../src/export/svg';
import * as cmd from '../src/store/commands';
import type { Obj } from '../src/model/types';

const svg = (o: Obj) => toSvg(cmd.addObj(createPage(), o), { box: { x: 0, y: 0, width: 600, height: 400 }, ids: [o.id], background: null, images: {}, measure: () => (s) => s.length * 8 });

describe('tables', () => {
  const t = tableObject(0, 0, [['Name', 'Qty'], ['Bolts', '40']]);
  it('lays cells out as a grid and finds the one under a point', () => {
    const boxes = cellBoxes(t);
    expect(boxes.length).toBe(4);
    expect(cellAt(t, { x: t.width - 5, y: t.height - 5 })).toEqual([1, 1]);
    expect(cellAt(t, { x: -5, y: 5 })).toBeNull();
  });
  it('edits cells and adds or removes rows and columns, keeping the box in step', () => {
    expect(setCell(t, 1, 0, 'Nuts').table!.cells[1][0]).toBe('Nuts');
    const bigger = resizeTable(t, 3, 3);
    expect([bigger.table!.cells.length, bigger.table!.cells[0].length, bigger.width / t.width, bigger.height / t.height]).toEqual([3, 3, 1.5, 1.5]);
    expect(resizeTable(t, 1, 1).table!.cells).toEqual([['Name']]);
  });
  it('reads rows pasted from a spreadsheet or CSV', () => {
    expect(parseRows('a\tb\n1\t2\n')).toEqual([['a', 'b'], ['1', '2']]);
    expect(parseRows('a,"b, c"\nd')).toEqual([['a', 'b, c'], ['d', '']]);
  });
  it('is drawn in SVG and survives validation', () => {
    expect(svg(t)).toContain('>Bolts<');
    const doc = createDoc();
    doc.pages[0] = cmd.addObj(createPage(), { ...t, id: 't' });
    expect(validateDoc(JSON.parse(JSON.stringify(doc))).pages[0].objects.t.table).toEqual(t.table);
  });
});

describe('hand-drawn look', () => {
  const square = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }, { x: 0, y: 0 }];
  it('wobbles the same way every time', () => {
    expect(roughPath(square, 'a')).toBe(roughPath(square, 'a'));
    expect(roughPath(square, 'a')).not.toBe(roughPath(square, 'b'));
  });
  it('is used for the outline when switched on', () => {
    const plain = svg(createObj('rect', { id: 'r' }));
    const rough = svg(createObj('rect', { id: 'r', rough: true }));
    expect(rough).toContain('<path');
    expect(plain).not.toContain('<path');
  });
});

describe('shape sets', () => {
  it('has process, cloud and floor-plan groups whose outlines all draw', () => {
    const titles = LIBRARY.map((g) => g.title);
    expect(titles).toEqual(expect.arrayContaining(['Business process (BPMN)', 'Cloud and infrastructure', 'Floor plan']));
    for (const item of LIBRARY.flatMap((g) => g.items)) {
      if (!item.over?.shape) continue;
      expect(SHAPE_DEFS[item.over.shape]).toBeDefined();
      expect(shapePath(item.over.shape, 0, 0, item.w, item.h)).not.toContain('NaN');
    }
    expect(new Set(LIBRARY.flatMap((g) => g.items.map((i) => i.id))).size).toBe(LIBRARY.flatMap((g) => g.items).length);
  });
});
