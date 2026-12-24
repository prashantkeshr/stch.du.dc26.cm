// Invisible text laid over a PDF page picture, so words can be searched, selected and copied.
import type { PDFFont, PDFPage } from 'pdf-lib';
import { center, rotate } from '../model/geometry';
import { cellBoxes } from '../model/table';
import { withDescendants } from '../model/tree';
import type { Obj, Page, TextStyle } from '../model/types';
import { labelBlocks, layoutText, type Measure } from '../render/text';

export interface TextLine { text: string; x: number; y: number; size: number; width: number }

/** Every line of text under the given objects, with the left end of its baseline. */
export function textLines(page: Page, ids: string[], measurer: (t: TextStyle) => Measure): TextLine[] {
  const out: TextLine[] = [];
  const block = (o: Obj, t: TextStyle, x: number, y: number, width: number) => {
    const measure = measurer(t);
    layoutText(t, width, measure).forEach((text, i) => {
      if (!text) return;
      const w = measure(text);
      const left = t.align === 'left' ? x : t.align === 'center' ? x + (width - w) / 2 : x + width - w;
      const middle = y + t.size * t.lineHeight * (i + 0.5);
      const at = rotate({ x: left, y: middle }, center(o), o.rotation);
      out.push({ text, x: at.x, y: at.y, size: t.size, width: w });
    });
  };
  for (const o of withDescendants(page, ids)) {
    if (!o.visible || !o.text || o.conn || o.curve) continue;
    if (o.table) {
      for (const c of cellBoxes(o)) if (c.content) {
        const t = { ...o.text, content: c.content, runs: undefined };
        const height = layoutText(t, c.width - 12, measurer(t)).length * t.size * t.lineHeight;
        block(o, t, c.x + 6, c.y + Math.max(2, (c.height - height) / 2), c.width - 12);
      }
    } else if (!o.text.content) continue;
    else if (o.type === 'text') block(o, o.text, o.x, o.y, o.width);
    else for (const b of labelBlocks(o, measurer(o.text)).blocks) block(o, b.style, b.x, b.y, b.width);
  }
  return out;
}

/** `place` turns a drawing position into a PDF one; `k` is the size of a drawing unit in points. */
export function pdfText(page: PDFPage, font: PDFFont, lines: TextLine[], place: (x: number, y: number) => [number, number], k: number) {
  const known = new Set(font.getCharacterSet());
  for (const line of lines) {
    // The built-in PDF font only holds Western characters; others stay in the picture only.
    const text = [...line.text].filter((c) => known.has(c.codePointAt(0)!)).join('');
    if (!text.trim()) continue;
    const natural = font.widthOfTextAtSize(text, line.size);
    const size = line.size * k * Math.min(1.5, Math.max(0.5, line.width / natural));
    const [x, y] = place(line.x, line.y + line.size * 0.35);
    page.drawText(text, { x, y, size, font, opacity: 0 });
  }
}
