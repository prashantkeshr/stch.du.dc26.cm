import { describe, expect, it } from 'vitest';
import { createPage } from '../src/model/factory';
import { diagramFromText } from '../src/model/fromText';
import { harmonies } from '../src/model/palette';
import { fromDrawio, toDrawio } from '../src/export/drawio';
import type { Page } from '../src/model/types';

const list = (p: Page) => Object.values(p.objects);
const words = (p: Page) => list(p).filter((o) => !o.conn).map((o) => o.text!.content).sort();

describe('diagram from text', () => {
  it('reads arrows into shapes and labelled connectors, reusing names', () => {
    const made = diagramFromText(createPage(), 'Start -> Check\nCheck -> Ship: yes\nCheck -> Start: no', { x: 0, y: 0 })!;
    expect(words(made.page)).toEqual(['Check', 'Ship', 'Start']);
    const links = list(made.page).filter((o) => o.conn);
    expect(links.map((o) => o.text?.content ?? '')).toEqual(['', 'yes', 'no']);
    const by = (t: string) => list(made.page).find((o) => !o.conn && o.text!.content === t)!;
    expect(by('Ship').y).toBeGreaterThan(by('Start').y);
  });
  it('reads an indented outline as a mind map', () => {
    const made = diagramFromText(createPage(), 'Trip\n  Travel\n    Train\n  Food', { x: 0, y: 0 })!;
    expect(words(made.page)).toEqual(['Food', 'Train', 'Travel', 'Trip']);
    expect(list(made.page).filter((o) => o.conn).length).toBe(3);
  });
  it('returns nothing for empty text', () => expect(diagramFromText(createPage(), '  \n ', { x: 0, y: 0 })).toBeNull());
});

describe('colour suggestions', () => {
  it('derives related colours from one', () => {
    const sets = harmonies('#ff0000');
    expect(sets.map((s) => s.name)).toContain('Complementary');
    expect(sets.find((s) => s.name === 'Complementary')!.colors).toContain('#00ffff');
    expect(sets.every((s) => s.colors.every((c) => /^#[0-9a-f]{6}$/.test(c)))).toBe(true);
  });
});

describe('draw.io files', () => {
  it('round-trips shapes, labels and connections', () => {
    const made = diagramFromText(createPage(), 'A -> B: go', { x: 0, y: 0 })!;
    const xml = toDrawio(made.page);
    expect(xml).toContain('<mxGraphModel');
    const back = fromDrawio(xml);
    expect(words(back)).toEqual(['A', 'B']);
    const link = list(back).find((o) => o.conn)!;
    expect([back.objects[link.conn!.a.id!].text!.content, back.objects[link.conn!.b.id!].text!.content, link.text!.content]).toEqual(['A', 'B', 'go']);
  });
  it('reads styles from a file made elsewhere and strips markup from labels', () => {
    const back = fromDrawio(`<mxfile><diagram><mxGraphModel><root><mxCell id="0"/><mxCell id="1" parent="0"/>
      <mxCell id="2" value="&lt;b&gt;Data&lt;/b&gt;&lt;br&gt;store" style="ellipse;fillColor=#ffeeaa;strokeColor=none;" vertex="1" parent="1"><mxGeometry x="10" y="20" width="120" height="60" as="geometry"/></mxCell>
      </root></mxGraphModel></diagram></mxfile>`);
    const o = list(back)[0];
    expect([o.type, o.fill, o.stroke, o.text!.content, o.x, o.width]).toEqual(['ellipse', '#ffeeaa', null, 'Data\nstore', 10, 120]);
  });
  it('rejects files that are not diagrams, and compressed ones', () => {
    expect(() => fromDrawio('<svg/>')).toThrow('draw.io');
    expect(() => fromDrawio('<mxfile><diagram>7Vtbc9o4FP41</diagram></mxfile>')).toThrow('compressed');
  });
});
