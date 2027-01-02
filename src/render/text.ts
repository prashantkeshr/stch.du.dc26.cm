import { SHAPE_DEFS } from '../model/shapes';
import { segments } from '../model/runs';
import type { TextStyle } from '../model/types';

export type Measure = (s: string) => number;

export const cssFont = (t: TextStyle) => `${t.italic ? 'italic ' : ''}${t.weight} ${t.size}px "${t.font}", sans-serif`;

export interface Line { text: string; /** room this line was given, where it differs from the column */ width?: number; /** position in the whole text of the first character after the list mark */ from: number; prefix: number }

/** Greedy word wrap with list prefixes. Used by the canvas, the SVG exporter and auto-height. */
export function layoutLines(t: TextStyle, width: number, measure: Measure, room?: (row: number) => { left: number; width: number }): Line[] {
  const lines: Line[] = [];
  let start = 0;
  /** The width of the line being filled, after leaving blank any rows with no room to write in. */
  const limit = (from: number) => {
    if (!room) return width;
    for (let skipped = 0; room(lines.length).width < Math.min(t.size * 4, width) && skipped < 500; skipped++) lines.push({ text: '', from, prefix: 0 });
    return room(lines.length).width;
  };
  t.content.split('\n').forEach((para, i) => {
    const prefix = t.list === 'bullet' ? '•  ' : t.list === 'number' ? `${i + 1}.  ` : '';
    let mark = prefix.length, from = start;
    let line = prefix;
    let fresh = true;
    const push = (text: string, used: number) => {
      lines.push({ text: text.trimEnd(), from, prefix: mark, ...(room ? { width: room(lines.length).width } : {}) });
      from += used;
      mark = 0;
    };
    for (const word of para.split(/(\s+)/)) {
      if (!word) continue;
      const most = limit(from);
      if (fresh || measure(line + word) <= most) {
        line += word;
        fresh = false;
      } else if (word.trim()) {
        push(line, line.length - mark);
        line = word;
      } else line += word;
      // Break a single word that is wider than the box.
      for (let max = limit(from); line.length > 1 && measure(line.trimEnd()) > max; max = limit(from)) {
        let n = line.length - 1;
        while (n > 1 && measure(line.slice(0, n)) > max) n--;
        push(line.slice(0, n), n - mark);
        line = line.slice(n);
      }
    }
    push(line, line.length - mark);
    start += para.length + 1;
  });
  return lines;
}

export const layoutText = (t: TextStyle, width: number, measure: Measure): string[] => layoutLines(t, width, measure).map((l) => l.text);

/** The pieces of one line and the full style of each. */
export function linePieces(t: TextStyle, line: Line): { text: string; style: TextStyle; color?: string; bg?: string; link?: string; script?: 'sup' | 'sub' }[] {
  const mark = line.text.slice(0, line.prefix);
  return [
    ...(mark ? [{ text: mark, style: t }] : []),
    ...segments(line.text.slice(line.prefix), line.from, t.runs).map(({ text, color, bg, link, script, scale, ...run }) => ({
      text, color, bg, link, script,
      style: { ...t, ...run, ...(script || scale ? { size: t.size * (script ? 0.65 : 1) * (scale ?? 1) } : {}), ...(link ? { underline: true } : {}) },
    })),
  ];
}

let ctx: CanvasRenderingContext2D | null = null;
export function measurer(t: TextStyle): Measure {
  ctx ??= document.createElement('canvas').getContext('2d')!;
  const c = ctx;
  return (s) => {
    c.font = cssFont(t);
    return c.measureText(s).width + s.length * t.letterSpacing;
  };
}

export const textHeight = (t: TextStyle, width: number, measure: Measure = measurer(t)) =>
  Math.ceil(Math.ceil(layoutText(t, columnWidth(t, width), measure).length / columnCount(t)) * t.size * t.lineHeight);

export const columnCount = (t: TextStyle) => Math.min(4, Math.max(1, Math.round(t.columns ?? 1)));
export const columnWidth = (t: TextStyle, width: number) => (width - (columnCount(t) - 1) * t.size) / columnCount(t);

/** Every line with the left edge and top of its place, filling one column after another. */
export function placeLines(t: TextStyle, width: number, measure: Measure): (Line & { left: number; top: number })[] {
  const cw = columnWidth(t, width), tall = t.size * t.lineHeight;
  const count = columnCount(t);
  if (!t.holes?.length) {
    const lines = layoutLines(t, cw, measure), per = Math.max(1, Math.ceil(lines.length / count));
    return lines.map((l, i) => ({ ...l, left: Math.floor(i / per) * (cw + t.size), top: (i % per) * tall }));
  }
  // Wrapping fills each column to the foot of the box before starting the next; the last one takes what is left over.
  const rows = count > 1 ? Math.max(1, Math.floor((t.boxHeight ?? Infinity) / tall)) : Infinity;
  const place = (row: number) => {
    const column = count > 1 ? Math.min(count - 1, Math.floor(row / rows)) : 0;
    return { x: column * (cw + t.size), top: (row - (column ? column * rows : 0)) * tall };
  };
  // The wider side of whatever is in a row takes the words.
  const room = (row: number) => {
    const { x, top } = place(row);
    const blocked = t.holes!.filter((h) => h.y < top + tall && h.y + h.height > top).sort((a, b) => a.x - b.x);
    let best = { left: x, width: 0 }, at = x;
    for (const h of [...blocked, { x: x + cw, width: 0 }]) {
      const free = Math.min(h.x, x + cw) - at;
      if (free > best.width) best = { left: at, width: free };
      at = Math.max(at, h.x + h.width);
    }
    return best;
  };
  return layoutLines(t, cw, measure, room).map((l, i) => ({ ...l, left: room(i).left, top: place(i).top }));
}

/** Where a shape's label is laid out, inside the shape's own box. */
export const labelBox = (o: { x: number; y: number; width: number; height: number }) => {
  const px = Math.min(12, o.width / 8), py = Math.min(8, o.height / 8);
  return { x: o.x + px, y: o.y + py, width: Math.max(8, o.width - px * 2), height: Math.max(8, o.height - py * 2) };
};
export const LABEL_INK = '#1c1d21';

export interface LabelBlock { style: TextStyle; x: number; y: number; width: number }
export interface Labelled { x: number; y: number; width: number; height: number; shape?: string; text?: TextStyle }

/** Where each part of a shape's label goes. Class and entity boxes are split by lines reading "---". */
export function labelBlocks(o: Labelled, measure?: Measure): { blocks: LabelBlock[]; rules: number[]; height: number } {
  const t = o.text!;
  const mode = (o.shape && SHAPE_DEFS[o.shape]?.label) || 'centre';
  const inner = labelBox(o);
  const height = (style: TextStyle, width: number) => textHeight(style, width, measure ?? measurer(style));
  if (mode === 'below') {
    const width = Math.max(o.width * 2, 120), x = o.x + (o.width - width) / 2;
    return { blocks: [{ style: t, x, y: o.y + o.height + 4, width }], rules: [], height: o.height };
  }
  if (mode === 'compartments') {
    const blocks: LabelBlock[] = [], rules: number[] = [];
    let y = o.y + 6;
    let at = 0;
    t.content.split(/\n-{3,}(?:\n|$)/).forEach((content, i) => {
      if (i) { rules.push(y + 4); y += 10; }
      const from = t.content.indexOf(content, at);
      at = from + content.length;
      const runs = t.runs?.map((r) => ({ ...r, from: r.from - from, to: r.to - from }));
      const style: TextStyle = { ...t, content, runs, align: i ? 'left' : 'center', weight: i ? t.weight : 700 };
      blocks.push({ style, x: inner.x, y, width: inner.width });
      y += height(style, inner.width);
    });
    return { blocks, rules, height: y - o.y + 6 };
  }
  const h = height(t, inner.width);
  const y = mode === 'top' ? o.y + Math.max(2, (Math.min(40, o.height) - h) / 2) : inner.y + Math.max(0, (inner.height - h) / 2);
  return { blocks: [{ style: t, x: inner.x, y, width: inner.width }], rules: [], height: h + 24 };
}

/** Extra space per gap that stretches a justified line to the box; 0 for the last line of a paragraph. */
export function justifySpace(t: TextStyle, lines: Line[], i: number, width: number, used: number): number {
  const line = lines[i], next = lines[i + 1];
  if (t.align !== 'justify' || !next || t.content.slice(line.from, next.from).includes('\n')) return 0;
  const gaps = line.text.length - line.text.replaceAll(' ', '').length;
  return gaps ? Math.max(0, (width - used) / gaps) : 0;
}

/** How far down a text box's words start. */
export const valignOffset = (t: TextStyle, height: number, used: number) => (t.valign ? Math.max(0, height - used) * (t.valign === 'middle' ? 0.5 : 1) : 0);
