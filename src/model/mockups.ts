// Things to try a design on. Each has a print area where a picture is placed.
import { createObj } from './factory';
import { fromWorld } from './path';
import type { Box, Obj } from './types';

export const PRODUCTS = [['tshirt', 'T-shirt'], ['mug', 'Mug'], ['poster', 'Framed poster'], ['card', 'Business card']] as const;
export type Product = (typeof PRODUCTS)[number][0];

const EDGE = { color: '#6b6f80', width: 2, dash: 'solid' as const };
const shape = (name: string, x: number, y: number, pts: [number, number][], fill: string): Obj =>
  createObj('vector', { name, fill, stroke: EDGE, ...fromWorld([{ closed: true, nodes: pts.map(([px, py]) => ({ p: { x: x + px, y: y + py } })) }]) });
const rect = (name: string, x: number, y: number, width: number, height: number, fill: string, radius = 0): Obj =>
  createObj('rect', { name, x, y, width, height, fill, radius, stroke: EDGE });

export function productMockup(kind: Product, x: number, y: number): { objects: Obj[]; area: Box } {
  if (kind === 'tshirt') return {
    objects: [shape('Shirt', x, y, [[120, 0], [190, 0], [210, 28], [240, 36], [270, 28], [290, 0], [360, 0], [480, 90], [420, 180], [370, 145], [370, 500], [110, 500], [110, 145], [60, 180], [0, 90]], '#f2f2f5')],
    area: { x: x + 160, y: y + 120, width: 160, height: 190 },
  };
  if (kind === 'mug') return {
    objects: [
      createObj('ellipse', { name: 'Handle', x: x + 270, y: y + 80, width: 130, height: 170, fill: null, stroke: { ...EDGE, width: 22 } }),
      rect('Mug', x, y + 30, 320, 300, '#ffffff', 26),
      createObj('ellipse', { name: 'Rim', x, y: y + 10, width: 320, height: 44, fill: '#d9dbe3', stroke: EDGE }),
    ],
    area: { x: x + 70, y: y + 90, width: 180, height: 190 },
  };
  if (kind === 'poster') return {
    objects: [rect('Frame', x, y, 380, 520, '#2b2c33'), rect('Mount', x + 18, y + 18, 344, 484, '#ffffff')],
    area: { x: x + 48, y: y + 48, width: 284, height: 424 },
  };
  return {
    objects: [rect('Card back', x + 60, y + 60, 420, 240, '#d9dbe3', 10), rect('Card', x, y, 420, 240, '#ffffff', 10)],
    area: { x: x + 24, y: y + 24, width: 372, height: 192 },
  };
}
