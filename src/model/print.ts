// Where a drawing goes on paper: sheet size, scale, tiling over several sheets and ink plates. Lengths in mm.
import type { Box } from './types';

export const SHEETS = {
  a5: ['A5', 148, 210], a4: ['A4', 210, 297], a3: ['A3', 297, 420], a2: ['A2', 420, 594],
  letter: ['Letter', 215.9, 279.4], legal: ['Legal', 215.9, 355.6], tabloid: ['Tabloid', 279.4, 431.8],
} as const;
export type SheetName = keyof typeof SHEETS;

/** One canvas pixel on paper at true size: 96 to the inch. */
export const MM = 25.4 / 96;
/** Room taken on each side by crop marks. */
export const MARK = 7;

export interface PrintOptions {
  paper: SheetName; orientation: 'auto' | 'portrait' | 'landscape'; margin: number;
  scale: 'fit' | 'percent'; percent: number; overlap: number; marks: boolean; bleed: number;
}
export interface Sheet {
  width: number; height: number;
  /** the part of the drawing on this sheet, in canvas pixels */
  clip: Box;
  /** where that part lands, inside any bleed: the line to trim on */
  at: { x: number; y: number; w: number; h: number };
  col: number; row: number; cols: number; rows: number;
}

function layout(box: Box, o: PrintOptions, landscape: boolean): { k: number; list: Sheet[] } {
  const [, short, long] = SHEETS[o.paper];
  const width = landscape ? long : short, height = landscape ? short : long;
  const edge = o.margin + (o.marks ? MARK : 0) + o.bleed;
  const pw = width - edge * 2, ph = height - edge * 2;
  if (pw <= o.overlap || ph <= o.overlap) throw new Error('The margins leave no room on the sheet.');
  const k = o.scale === 'fit' ? Math.min(pw / box.width, ph / box.height) : (MM * o.percent) / 100;
  const w = box.width * k, h = box.height * k;
  const count = (art: number, room: number) => (art <= room + 0.01 ? 1 : Math.ceil((art - o.overlap) / (room - o.overlap)));
  const cols = count(w, pw), rows = count(h, ph);
  if (cols * rows > 100) throw new Error(`That would take ${cols * rows} sheets. Lower the scale.`);
  const list: Sheet[] = [];
  for (let row = 0; row < rows; row++)
    for (let col = 0; col < cols; col++) {
      const left = col * (pw - o.overlap), top = row * (ph - o.overlap);
      const tw = Math.min(pw, w - left), th = Math.min(ph, h - top);
      list.push({
        width, height, col, row, cols, rows,
        clip: { x: box.x + left / k, y: box.y + top / k, width: tw / k, height: th / k },
        // A single sheet is centred; tiles start at the corner so that they join up.
        at: { x: cols === 1 ? (width - tw) / 2 : edge, y: rows === 1 ? (height - th) / 2 : edge, w: tw, h: th },
      });
    }
  return { k, list };
}

export function sheets(box: Box, o: PrintOptions): Sheet[] {
  if (o.orientation !== 'auto') return layout(box, o, o.orientation === 'landscape').list;
  const tried: { k: number; list: Sheet[] }[] = [];
  let failed: unknown;
  // Sideways first when the drawing is wide, so that it wins a tie.
  for (const landscape of box.width >= box.height ? [true, false] : [false, true])
    try { tried.push(layout(box, o, landscape)); } catch (e) { failed = e; }
  if (!tried.length) throw failed;
  return tried.sort((a, b) => a.list.length - b.list.length || b.k - a.k)[0].list;
}

export const PLATES = ['Cyan', 'Magenta', 'Yellow', 'Black'] as const;

/** How light a pixel is on one ink's plate (black where the ink goes), by the simple formula without a colour profile. */
export function plate(r: number, g: number, b: number, ink: number): number {
  const k = 1 - Math.max(r, g, b) / 255;
  const amount = ink === 3 ? k : k >= 1 ? 0 : (1 - [r, g, b][ink] / 255 - k) / (1 - k);
  return Math.round((1 - amount) * 255);
}
