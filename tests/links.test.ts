import { describe, expect, it } from 'vitest';
import { createDoc, createObj, createPage } from '../src/model/factory';
import { attachmentObject, safeUrl } from '../src/model/links';
import { validateDoc } from '../src/model/validate';
import { toSvg } from '../src/export/svg';
import * as cmd from '../src/store/commands';

describe('web links', () => {
  it('accepts web and mail addresses only', () => {
    expect(safeUrl('example.com/a b')).toBe('https://example.com/a%20b');
    expect(safeUrl('http://x.org')).toBe('http://x.org/');
    expect(safeUrl('mailto:a@b.co')).toBe('mailto:a@b.co');
    for (const bad of ['javascript:alert(1)', 'data:text/html,x', 'file:///c:/x', '', 'just words']) expect(safeUrl(bad)).toBeNull();
  });
  it('is dropped from untrusted files unless safe, and written to SVG', () => {
    const doc = createDoc();
    doc.pages[0] = cmd.addObj(cmd.addObj(createPage(), createObj('rect', { id: 'a', url: 'https://x.org/' })), createObj('rect', { id: 'b', url: 'javascript:alert(1)' }));
    const page = validateDoc(JSON.parse(JSON.stringify(doc))).pages[0];
    expect([page.objects.a.url, page.objects.b.url]).toEqual(['https://x.org/', undefined]);
    const svg = toSvg(page, { box: { x: 0, y: 0, width: 200, height: 200 }, ids: ['a'], background: null, images: {}, measure: () => () => 0 });
    expect(svg).toContain('<a href="https://x.org/"');
  });
});

describe('attachments', () => {
  it('makes a labelled card that keeps its file through validation', () => {
    const card = attachmentObject({ id: 'f', name: 'Talk.mp3', mime: 'audio/mpeg', width: 1, height: 1 }, 0, 0);
    expect([card.media, card.assetId, card.text!.content]).toEqual(['audio', 'f', 'Talk.mp3']);
    const doc = createDoc();
    doc.pages[0] = cmd.addObj(createPage(), { ...card, id: 'c' });
    expect(validateDoc(JSON.parse(JSON.stringify(doc))).pages[0].objects.c.media).toBe('audio');
  });
});
