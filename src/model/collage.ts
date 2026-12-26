// Photo grids: slots on the board that pictures fill without stretching.
import type { Box, Crop } from './types';

export const GRIDS: [string, string][] = [['1x2', 'Two side by side'], ['1x3', 'Three columns'], ['strip', 'Three rows'], ['2x2', 'Four'], ['3x3', 'Nine'], ['big-and-two', 'One large and two']];

export function gridSlots(layout: string, width: number, height: number, gap: number): Box[] {
  const cells = (cols: number, rows: number) => {
    const w = (width - gap * (cols - 1)) / cols, h = (height - gap * (rows - 1)) / rows;
    return Array.from({ length: cols * rows }, (_, i) => ({ x: (i % cols) * (w + gap), y: Math.floor(i / cols) * (h + gap), width: w, height: h }));
  };
  if (layout === 'big-and-two') {
    const side = (width - gap) / 3, half = (height - gap) / 2;
    return [{ x: 0, y: 0, width: side * 2, height }, { x: side * 2 + gap, y: 0, width: side, height: half }, { x: side * 2 + gap, y: half + gap, width: side, height: half }];
  }
  if (layout === '1x2') return cells(2, 1);
  if (layout === '1x3') return cells(3, 1);
  if (layout === 'strip') return cells(1, 3);
  return layout === '3x3' ? cells(3, 3) : cells(2, 2);
}

/** The middle part of a picture that has the same shape as the box. */
export function coverCrop(imageW: number, imageH: number, boxW: number, boxH: number): Crop {
  const picture = imageW / imageH, box = boxW / boxH;
  const w = picture > box ? box / picture : 1, h = picture > box ? 1 : picture / box;
  return { x: (1 - w) / 2, y: (1 - h) / 2, w, h };
}

/** A centred crop of the given width-to-height shape. */
export const ratioCrop = (imageW: number, imageH: number, ratio: number) => coverCrop(imageW, imageH, ratio, 1);

/** The biggest upright rectangle of the same shape that fits inside the picture after turning it. */
export function innerCrop(width: number, height: number, degrees: number) {
  const a = (Math.abs(degrees) * Math.PI) / 180, cos = Math.cos(a), sin = Math.sin(a);
  const k = Math.min(width / (width * cos + height * sin), height / (width * sin + height * cos));
  return { width: Math.round(width * k), height: Math.round(height * k) };
}
