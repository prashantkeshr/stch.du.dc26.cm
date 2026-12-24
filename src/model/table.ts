// Tables: a rectangle that carries a grid of words. Columns and rows are equal in size.
import { createObj, textStyle } from './factory';
import { center, rotate } from './geometry';
import type { Box, Obj, Point } from './types';

const CELL_W = 130, CELL_H = 36;
export const MAX_ROWS = 200, MAX_COLS = 30;

export function tableObject(x: number, y: number, cells: string[][] = [['', '', ''], ['', '', ''], ['', '', '']]): Obj {
  const cols = Math.min(MAX_COLS, Math.max(1, ...cells.map((r) => r.length)));
  const grid = cells.slice(0, MAX_ROWS).map((r) => Array.from({ length: cols }, (_, i) => r[i] ?? ''));
  return createObj('rect', {
    name: 'Table', x, y, width: cols * CELL_W, height: grid.length * CELL_H, fill: '#ffffff',
    stroke: { color: '#8a8f9e', width: 1, dash: 'solid' },
    table: { cells: grid, header: true },
    text: textStyle({ size: 14 }),
  });
}

export function cellBoxes(o: Obj): (Box & { row: number; col: number; content: string })[] {
  const cells = o.table!.cells;
  const h = o.height / cells.length, w = o.width / cells[0].length;
  return cells.flatMap((r, row) => r.map((content, col) => ({ row, col, content, x: o.x + col * w, y: o.y + row * h, width: w, height: h })));
}

export function cellAt(o: Obj, p: Point): [number, number] | null {
  const q = rotate(p, center(o), -o.rotation);
  const hit = cellBoxes(o).find((c) => q.x >= c.x && q.x <= c.x + c.width && q.y >= c.y && q.y <= c.y + c.height);
  return hit ? [hit.row, hit.col] : null;
}

export const setCell = (o: Obj, row: number, col: number, value: string): Obj => ({
  ...o, table: { ...o.table!, cells: o.table!.cells.map((r, i) => (i === row ? r.map((c, k) => (k === col ? value : c)) : r)) },
});

/** Adds or removes rows and columns at the end; each keeps its size. */
export function resizeTable(o: Obj, rows: number, cols: number): Obj {
  const old = o.table!.cells;
  const r = Math.min(MAX_ROWS, Math.max(1, Math.round(rows))), c = Math.min(MAX_COLS, Math.max(1, Math.round(cols)));
  return {
    ...o,
    width: (o.width / old[0].length) * c, height: (o.height / old.length) * r,
    table: { ...o.table!, cells: Array.from({ length: r }, (_, i) => Array.from({ length: c }, (_, k) => old[i]?.[k] ?? '')) },
  };
}

/** Text pasted from a spreadsheet (tabs) or a CSV file. */
export function parseRows(source: string): string[][] {
  const tab = source.includes('\t') ? '\t' : ',';
  const rows: string[][] = [[]];
  let cell = '', quoted = false;
  const text = source.replace(/\r\n?/g, '\n').replace(/\n+$/, '');
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch !== '"') cell += ch;
      else if (text[i + 1] === '"') { cell += '"'; i++; }
      else quoted = false;
    } else if (ch === '"' && !cell) quoted = true;
    else if (ch === tab) { rows[rows.length - 1].push(cell); cell = ''; }
    else if (ch === '\n') { rows[rows.length - 1].push(cell); cell = ''; rows.push([]); }
    else cell += ch;
  }
  rows[rows.length - 1].push(cell);
  const cols = Math.max(...rows.map((r) => r.length));
  return rows.map((r) => Array.from({ length: cols }, (_, i) => r[i] ?? ''));
}
