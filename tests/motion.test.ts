import { describe, expect, it } from 'vitest';
import { TEMPLATES } from '../src/dashboard/templates';
import { createObj, createPage } from '../src/model/factory';
import { entrance, ENTRANCES, TRANSITIONS } from '../src/model/motion';
import { validateDoc } from '../src/model/validate';
import { toHtml } from '../src/export/html';
import * as cmd from '../src/store/commands';

describe('motion', () => {
  it('has keyframes for every named effect', () => {
    for (const name of [...TRANSITIONS, ...ENTRANCES]) expect(entrance(name)!.length).toBe(2);
    expect(entrance(undefined)).toBeNull();
  });
  it('is carried into the exported web page', () => {
    let page = cmd.addObj(createPage(), createObj('frame', { id: 'f', transition: 'fade' }));
    page = cmd.addObj(page, createObj('rect', { id: 'r', anim: 'rise' }), 'f');
    const html = toHtml(page, ['f'], () => '');
    expect(html).toContain('@keyframes m-fade');
    expect(html).toMatch(/animation:m-rise [^"]*0\.\d+s both/);
    expect(html).toContain('prefers-reduced-motion');
  });
});

describe('templates', () => {
  it('has a good spread, each one opening cleanly', () => {
    expect(TEMPLATES.length).toBeGreaterThanOrEqual(14);
    expect(new Set(TEMPLATES.map((t) => t.id)).size).toBe(TEMPLATES.length);
    for (const t of TEMPLATES) {
      const doc = t.make();
      const back = validateDoc(JSON.parse(JSON.stringify(doc)));
      expect([t.id, Object.keys(back.pages[0].objects).filter((i) => !(i in doc.pages[0].objects)), Object.keys(doc.pages[0].objects).filter((i) => !(i in back.pages[0].objects))]).toEqual([t.id, [], []]);
      expect([t.id, Object.keys(back.pages[0].objects).length]).toEqual([t.id, Object.keys(doc.pages[0].objects).length]);
      expect(Object.keys(doc.pages[0].objects).length).toBeGreaterThan(2);
    }
  });
});
