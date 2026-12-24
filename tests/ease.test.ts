import { describe, expect, it } from 'vitest';
import { createDoc, createObj, textStyle } from '../src/model/factory';
import { quickAdd } from '../src/model/quickAdd';
import { searchCommands } from '../src/ui/search';
import { intersects, objBounds } from '../src/model/geometry';
import * as cmd from '../src/store/commands';

const start = () => cmd.addObj(createDoc().pages[0], createObj('rect', { id: 'a', x: 0, y: 0, width: 160, height: 60, radius: 8, fill: '#ff0000', text: textStyle({ content: 'Start' }) }));

describe('quick add', () => {
  it('places a matching empty shape on that side and joins the two', () => {
    const r = quickAdd(start(), 'a', 'r')!;
    const made = r.page.objects[r.id];
    expect([made.type, made.fill, made.radius, made.width, made.height, made.text]).toEqual(['rect', '#ff0000', 8, 160, 60, undefined]);
    expect([made.x > 160, made.y]).toEqual([true, 0]);
    const link = Object.values(r.page.objects).find((o) => o.conn)!;
    expect([link.conn!.a.id, link.conn!.a.side, link.conn!.b.id, link.conn!.b.side]).toEqual(['a', 'r', r.id, 'l']);
  });
  it('works upwards and never lands on an existing shape', () => {
    let page = start();
    const first = quickAdd(page, 'a', 't')!;
    expect(first.page.objects[first.id].y).toBeLessThan(-60);
    const second = quickAdd(first.page, 'a', 't')!;
    expect(intersects(objBounds(second.page.objects[first.id]), objBounds(second.page.objects[second.id]))).toBe(false);
  });
  it('declines things connectors cannot attach to', () => {
    {
      const page = cmd.addObj(createDoc().pages[0], createObj('line', { id: 'l' }));
      expect(quickAdd(page, 'l', 'r')).toBeNull();
    }
  });
});

describe('command search', () => {
  const list = [
    { id: '1', title: 'Rectangle', group: 'Tools', keywords: 'box square' },
    { id: '2', title: 'Export', group: 'File', keywords: 'download png pdf svg' },
    { id: '3', title: 'Zoom to fit', group: 'View' },
    { id: '4', title: 'Add Database', group: 'Shapes', keywords: 'cylinder' },
    { id: '5', title: 'Toggle grid', group: 'View' },
  ];
  const ids = (q: string) => searchCommands(list, q).map((c) => c.id);

  it('lists everything for an empty query', () => expect(ids('  ')).toEqual(['1', '2', '3', '4', '5']));
  it('matches word starts, keywords and several words', () => {
    expect(ids('rect')).toEqual(['1']);
    expect(ids('pdf')).toEqual(['2']);
    expect(ids('fit zoom')).toEqual(['3']);
    expect(ids('data')).toEqual(['4']);
  });
  it('ranks a title match above a keyword match', () => {
    expect(ids('d')[0]).toBe('4');
  });
  it('forgives skipped letters but not nonsense', () => {
    expect(ids('rctngl')).toEqual(['1']);
    expect(ids('qqq')).toEqual([]);
  });
});
