import type { TextStyle } from '../model/types';

export type Measure = (s: string) => number;

export const cssFont = (t: TextStyle) => `${t.italic ? 'italic ' : ''}${t.weight} ${t.size}px "${t.font}", sans-serif`;

/** Greedy word wrap with list prefixes. Used by the canvas, the SVG exporter and auto-height. */
export function layoutText(t: TextStyle, width: number, measure: Measure): string[] {
  const lines: string[] = [];
  t.content.split('\n').forEach((para, i) => {
    const prefix = t.list === 'bullet' ? '•  ' : t.list === 'number' ? `${i + 1}.  ` : '';
    let line = prefix;
    let fresh = true;
    for (const word of para.split(/(\s+)/)) {
      if (!word) continue;
      if (fresh || measure(line + word) <= width) {
        line += word;
        fresh = false;
      } else if (word.trim()) {
        lines.push(line.trimEnd());
        line = word;
      } else line += word;
      // Break a single word that is wider than the box.
      while (line.length > 1 && measure(line.trimEnd()) > width) {
        let n = line.length - 1;
        while (n > 1 && measure(line.slice(0, n)) > width) n--;
        lines.push(line.slice(0, n));
        line = line.slice(n);
      }
    }
    lines.push(line.trimEnd());
  });
  return lines;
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
  Math.ceil(layoutText(t, width, measure).length * t.size * t.lineHeight);

/** Where a shape's label is laid out, inside the shape's own box. */
export const labelBox = (o: { x: number; y: number; width: number; height: number }) => {
  const px = Math.min(12, o.width / 8), py = Math.min(8, o.height / 8);
  return { x: o.x + px, y: o.y + py, width: Math.max(8, o.width - px * 2), height: Math.max(8, o.height - py * 2) };
};
export const LABEL_INK = '#1c1d21';
