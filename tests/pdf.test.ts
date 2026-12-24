import { describe, expect, it } from 'vitest';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import { createObj, createPage, textStyle } from '../src/model/factory';
import { pdfText, textLines } from '../src/export/pdfText';
import { pageObjects } from '../src/storage/pdfImport';
import * as cmd from '../src/store/commands';

const measure = () => (s: string) => s.length * 10;

describe('text behind a PDF page', () => {
  const page = cmd.addObj(cmd.addObj(createPage(), createObj('text', { id: 't', x: 10, y: 20, width: 200, height: 40, text: textStyle({ content: 'Hello\nworld', size: 20, lineHeight: 1.5 }) })),
    createObj('rect', { id: 'r', x: 0, y: 100, width: 100, height: 60, text: textStyle({ content: 'Box', align: 'center' }) }));
  it('gives every line its place on the drawing', () => {
    const lines = textLines(page, ['t', 'r'], measure);
    expect(lines.map((l) => l.text)).toEqual(['Hello', 'world', 'Box']);
    expect([lines[0].x, lines[0].y, lines[1].y]).toEqual([10, 35, 65]);
    expect(lines[2].x).toBe(35);
  });
  it('can be written into a PDF, skipping characters the font cannot hold', async () => {
    const pdf = await PDFDocument.create();
    const font = await pdf.embedFont(StandardFonts.Helvetica);
    expect(() => pdfText(pdf.addPage([200, 200]), font, [{ text: 'ok ✓ हिन्दी', x: 0, y: 20, size: 12, width: 50 }], (x, y) => [x, 200 - y], 1)).not.toThrow();
  });
});

describe('importing a PDF', () => {
  it('lays pages out as named frames side by side, each holding its picture', () => {
    const objs = pageObjects('report', [{ assetId: 'a', width: 600, height: 800 }, { assetId: 'b', width: 800, height: 600 }], { x: 0, y: 0 });
    const frames = objs.filter((o) => o.type === 'frame'), pictures = objs.filter((o) => o.type === 'image');
    expect(frames.map((f) => [f.name, f.x, f.children!.length])).toEqual([['report, page 1', 0, 1], ['report, page 2', 640, 1]]);
    expect(pictures.map((p) => [p.parentId === frames[0].id || p.parentId === frames[1].id, p.assetId, p.locked])).toEqual([[true, 'a', false], [true, 'b', false]]);
  });
});
