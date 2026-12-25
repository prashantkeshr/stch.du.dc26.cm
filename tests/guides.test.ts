import { describe, expect, it } from 'vitest';
import { createDoc, createObj } from '../src/model/factory';
import { columnEdges } from '../src/model/guides';
import { validateDoc } from '../src/model/validate';
import * as cmd from '../src/store/commands';

describe('ruler guides and column grids', () => {
  const frame = createObj('frame', { x: 100, y: 0, width: 400, height: 300, grid: { columns: 3, gutter: 20, margin: 30 } });

  it('gives both edges of every column', () => {
    expect(columnEdges(frame)).toEqual([130, 230, 250, 350, 370, 470]);
    expect(columnEdges({ ...frame, grid: undefined })).toEqual([]);
  });

  it('keeps guides and grids when a project is reopened', () => {
    const doc = createDoc('d');
    doc.pages[0] = { ...cmd.addObj(doc.pages[0], frame), guides: [{ axis: 'x', at: 42 }, { axis: 'y', at: -7 }] };
    const back = validateDoc(JSON.parse(JSON.stringify(doc)));
    expect(back.pages[0].guides).toEqual([{ axis: 'x', at: 42 }, { axis: 'y', at: -7 }]);
    expect(back.pages[0].objects[frame.id].grid).toEqual({ columns: 3, gutter: 20, margin: 30 });
  });
});
