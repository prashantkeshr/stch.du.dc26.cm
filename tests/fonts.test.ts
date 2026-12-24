import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { createDoc, createObj, createPage, textStyle } from '../src/model/factory';
import { segments, shiftRuns, styleRange } from '../src/model/runs';
import { layoutLines } from '../src/render/text';
import { validateDoc } from '../src/model/validate';
import { sniffAsset } from '../src/storage/assets';
import { toSvg } from '../src/export/svg';
import * as cmd from '../src/store/commands';

describe('styling words', () => {
  it('adds, merges and switches off a style on a range', () => {
    const bold = styleRange(undefined, 0, 5, { weight: 700 }, 11);
    const both = styleRange(bold, 3, 11, { italic: true }, 11);
    expect(both).toEqual([{ from: 0, to: 3, weight: 700 }, { from: 3, to: 5, weight: 700, italic: true }, { from: 5, to: 11, italic: true }]);
    expect(styleRange(bold, 0, 5, { weight: undefined }, 11)).toBeUndefined();
  });
  it('keeps styles on their words when text is typed before them', () => {
    const runs = [{ from: 6, to: 11, color: '#ff0000' }];
    expect(shiftRuns(runs, 'hello world', 'oh hello world')).toEqual([{ from: 9, to: 14, color: '#ff0000' }]);
    expect(shiftRuns(runs, 'hello world', 'hello ')).toBeUndefined();
  });
  it('splits a line into styled pieces', () => {
    expect(segments('hello world', 0, [{ from: 6, to: 11, weight: 700 }])).toEqual([{ text: 'hello ' }, { text: 'world', weight: 700 }]);
  });
  it('knows where each wrapped line starts in the text', () => {
    const lines = layoutLines(textStyle({ content: 'aaa bbb\nccc', list: 'bullet' }), 60, (s) => s.length * 10);
    expect(lines.map((l) => [l.from, l.text.slice(l.prefix)])).toEqual([[0, 'aaa'], [4, 'bbb'], [8, 'ccc']]);
  });
  it('writes styled pieces to SVG and survives validation', () => {
    const doc = createDoc();
    doc.pages[0] = cmd.addObj(createPage(), createObj('text', { id: 't', width: 300, text: textStyle({ content: 'hi there', runs: [{ from: 3, to: 8, weight: 800, color: '#00ff00', font: 'Georgia' }] }) }));
    const page = validateDoc(JSON.parse(JSON.stringify(doc))).pages[0];
    expect(page.objects.t.text!.runs).toEqual([{ from: 3, to: 8, weight: 800, color: '#00ff00', font: 'Georgia' }]);
    const out = toSvg(page, { box: { x: 0, y: 0, width: 300, height: 50 }, ids: ['t'], background: null, images: {}, measure: () => (s) => s.length * 10 });
    expect(out).toMatch(/<tspan[^>]*font-weight="800"[^>]*>there<\/tspan>/);
  });
});

describe('asset types', () => {
  const head = (s: string) => new TextEncoder().encode(s);
  it('recognises fonts, media and documents by their bytes', () => {
    expect(sniffAsset(head('wOF2....'))).toBe('font/woff2');
    expect(sniffAsset(new Uint8Array([0, 1, 0, 0, 0, 1]))).toBe('font/ttf');
    expect(sniffAsset(head('%PDF-1.7'))).toBe('application/pdf');
    expect(sniffAsset(head('ID3....'))).toBe('audio/mpeg');
    expect(sniffAsset(head('....ftypisom'))).toBe('video/mp4');
    expect(sniffAsset(head('plain words'))).toBeNull();
  });
});

describe('project files', () => {
  it('keep fonts and attachments, not only pictures, after a round trip', async () => {
    const { toZipFile, importProject } = await import('../src/export/project');
    const { storeAsset } = await import('../src/storage/assets');
    const doc = createDoc();
    for (const [name, head] of [['My Hand', 'wOF2 font'], ['notes.txt', 'plain notes']]) {
      const meta = await storeAsset(new Blob([head]), name);
      doc.assets[meta.id] = meta;
    }
    const back = await importProject(await toZipFile(doc));
    expect(back.missing).toBe(0);
    expect(Object.values(back.doc.assets).map((a) => [a.name, a.mime])).toEqual([['My Hand', 'font/woff2'], ['notes.txt', 'application/octet-stream']]);
  });
});
