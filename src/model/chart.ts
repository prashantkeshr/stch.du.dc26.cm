// Charts made of ordinary shapes, so every part can be recoloured or moved and exports need nothing extra.
import { createObj, textStyle } from './factory';
import type { Box, Obj } from './types';

export type ChartKind = 'column' | 'bar' | 'line' | 'pie' | 'donut';
export const CHARTS: [ChartKind, string][] = [['column', 'Columns'], ['bar', 'Bars'], ['line', 'Line'], ['pie', 'Pie'], ['donut', 'Donut']];
export const CHART_COLOURS = ['#2f4fe0', '#c2184b', '#1f9d68', '#e0a526', '#8b5cf6', '#1ea7e0', '#d64545', '#5b6075'];
export type Rows = [string, number][];

/** One row per line: a label, then a number after a tab, comma or semicolon. */
export function parseData(text: string): Rows {
  return text.split('\n').flatMap((line): Rows => {
    const m = /^(.*?)\s*[\t;,]\s*(-?[\d,]*\.?\d+)\s*$/.exec(line.trim());
    const value = m ? Number(m[2].replace(/,/g, '')) : NaN;
    return Number.isFinite(value) ? [[m![1].slice(0, 40), value]] : [];
  }).slice(0, 24);
}

const words = (content: string, x: number, y: number, width: number, align: 'left' | 'center' | 'right' = 'center') =>
  createObj('text', { name: content, x, y, width, height: 18, fill: '#3b3f4d', stroke: null, text: textStyle({ content, size: 12, align }) });

export function chartObjects(rows: Rows, kind: ChartKind, box: Box, colours: string[] = CHART_COLOURS): Obj[] {
  const colour = (i: number) => colours[i % colours.length];
  const { x, y, width, height } = box;
  const out: Obj[] = [];
  if (!rows.length) return out;

  if (kind === 'pie' || kind === 'donut') {
    const total = rows.reduce((n, [, v]) => n + Math.max(0, v), 0) || 1;
    const size = Math.min(height, width * 0.62), r = size / 2;
    let at = -90;
    rows.forEach(([label, value], i) => {
      const sweep = (Math.max(0, value) / total) * 360;
      const steps = Math.max(2, Math.ceil(sweep / 4));
      const arc = (radius: number) => Array.from({ length: steps + 1 }, (_, k) => {
        const a = ((at + (sweep * k) / steps) * Math.PI) / 180;
        return { u: (r + radius * Math.cos(a)) / size, v: (r + radius * Math.sin(a)) / size };
      });
      const nodes = [...arc(r), ...(kind === 'donut' ? arc(r * 0.55).reverse() : [{ u: 0.5, v: 0.5 }])];
      out.push(createObj('vector', { name: `Slice ${label}`, x, y: y + (height - size) / 2, width: size, height: size, fill: colour(i), stroke: { color: '#ffffff', width: 1.5, dash: 'solid' }, paths: [{ closed: true, nodes }] }));
      const ly = y + i * 22 + 8;
      out.push(createObj('rect', { name: `Key ${label}`, x: x + size + 20, y: ly + 3, width: 11, height: 11, fill: colour(i), stroke: null, radius: 2 }));
      out.push(words(`${label}  ${Math.round((value / total) * 100)}%`, x + size + 38, ly, Math.max(40, width - size - 38), 'left'));
      at += sweep;
    });
    return out;
  }

  const top = Math.max(0, ...rows.map(([, v]) => v)) || 1, low = Math.min(0, ...rows.map(([, v]) => v));
  const span = top - low;
  if (kind === 'bar') {
    const labels = Math.min(120, width * 0.25), plot = width - labels - 40, row = height / rows.length;
    rows.forEach(([label, value], i) => {
      const w = Math.max(1, (Math.abs(value) / span) * plot), zero = x + labels + (-low / span) * plot;
      const by = y + i * row + row * 0.18, h = row * 0.64;
      out.push(createObj('rect', { name: `Bar ${label}`, x: value < 0 ? zero - w : zero, y: by, width: w, height: h, fill: colour(0), stroke: null }));
      out.push(words(label, x, by + h / 2 - 9, labels - 8, 'right'));
      out.push(words(String(value), (value < 0 ? zero : zero + w) + 4, by + h / 2 - 9, 36, 'left'));
    });
    return out;
  }

  const plotTop = y + 20, plot = height - 44, slot = width / rows.length;
  const zero = plotTop + (top / span) * plot;
  const yOf = (v: number) => plotTop + ((top - v) / span) * plot;
  out.push(createObj('rect', { name: 'Axis', x, y: zero, width, height: 1, fill: '#9aa0b4', stroke: null }));
  if (kind === 'line') {
    const pts = rows.map(([, v], i) => ({ x: x + slot * (i + 0.5), y: yOf(v) }));
    const ys = pts.map((p) => p.y), minX = pts[0].x, w = pts[pts.length - 1].x - minX || 1, minY = Math.min(...ys), h = Math.max(...ys) - minY || 1;
    out.push(createObj('path', { name: 'Line', x: minX, y: minY, width: w, height: h, stroke: { color: colour(0), width: 3, dash: 'solid' }, points: pts.map((p) => [(p.x - minX) / w, (p.y - minY) / h, 0.5]) }));
  }
  rows.forEach(([label, value], i) => {
    const cx = x + slot * (i + 0.5);
    if (kind === 'column') out.push(createObj('rect', { name: `Bar ${label}`, x: cx - slot * 0.32, y: Math.min(zero, yOf(value)), width: slot * 0.64, height: Math.max(1, Math.abs(yOf(value) - zero)), fill: colour(0), stroke: null }));
    else out.push(createObj('ellipse', { name: `Point ${label}`, x: cx - 4, y: yOf(value) - 4, width: 8, height: 8, fill: colour(0), stroke: null }));
    out.push(words(String(value), cx - slot / 2, yOf(value) - (value < 0 ? -4 : 20), slot));
    out.push(words(label, cx - slot / 2, y + height - 18, slot));
  });
  return out;
}
