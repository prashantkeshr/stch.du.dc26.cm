import { describe, expect, it } from 'vitest';
import { createObj, createPage } from '../src/model/factory';
import * as cmd from '../src/store/commands';
import { toDrawio } from '../src/export/drawio';

const box = (x: number, y: number, width: number, height: number) => ({ x, y, width, height });

describe('pictures stay with their sheet', () => {
  const picture = createObj('image', { ...box(40, 40, 100, 80), assetId: 'a1' });
  const outside = createObj('rect', box(900, 900, 50, 50));
  const frame = createObj('frame', box(0, 0, 300, 300));
  let page = createPage();
  for (const o of [picture, outside, frame]) page = cmd.addObj(page, o);

  it('a frame drawn around existing items takes them in, so they show above it and export with it', () => {
    const next = cmd.adoptInside(page, frame.id);
    expect(next.objects[frame.id].children).toEqual([picture.id]);
    expect(next.objects[picture.id].parentId).toBe(frame.id);
    expect(next.order).toEqual([outside.id, frame.id]);
  });

  it('draw.io export keeps pictures', () => {
    const xml = toDrawio(page, { a1: 'data:image/png;base64,QUJD' });
    expect(xml).toContain('shape=image');
    expect(xml).toContain('image=data:image/png,QUJD');
  });
});
