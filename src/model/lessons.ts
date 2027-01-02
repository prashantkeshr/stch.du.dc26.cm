// Step-by-step drawing sheets: each panel repeats the lines so far in grey and adds the next in ink.
import { createObj, textStyle } from './factory';
import { fromWorld, type WPath } from './path';
import type { Obj, Point } from './types';

type Line = [number, number][];
/** Points of an oval in the 200 by 200 panel. */
const oval = (cx: number, cy: number, rx: number, ry = rx, from = 0, to = 360): Line =>
  Array.from({ length: 33 }, (_, i) => { const a = ((from + ((to - from) * i) / 32) * Math.PI) / 180; return [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]; });

interface Step { say: string; lines: Line[] }
export const LESSONS: Record<string, Step[]> = {
  Cube: [
    { say: 'Draw a square.', lines: [[[40, 70], [130, 70], [130, 160], [40, 160], [40, 70]]] },
    { say: 'Draw a second square, up and to the right.', lines: [[[70, 40], [160, 40], [160, 130], [70, 130], [70, 40]]] },
    { say: 'Join the matching corners.', lines: [[[40, 70], [70, 40]], [[130, 70], [160, 40]], [[130, 160], [160, 130]], [[40, 160], [70, 130]]] },
  ],
  Sphere: [
    { say: 'Draw a circle.', lines: [oval(100, 100, 70)] },
    { say: 'Add the edge of the shadow as a curve.', lines: [oval(100, 100, 40, 70, -90, 90)] },
    { say: 'Put an oval shadow under it.', lines: [oval(112, 178, 62, 10)] },
  ],
  Face: [
    { say: 'Draw an oval for the head.', lines: [oval(100, 100, 58, 78)] },
    { say: 'Halve it down the middle and across.', lines: [[[100, 22], [100, 178]], [[42, 100], [158, 100]]] },
    { say: 'Set the eyes on the cross line.', lines: [oval(76, 100, 13, 7), oval(124, 100, 13, 7)] },
    { say: 'Nose halfway to the chin, then the mouth.', lines: [[[100, 108], [92, 138], [104, 140]], oval(100, 150, 22, 10, 20, 160)] },
  ],
  'One-point room': [
    { say: 'Draw the far wall and mark a point in it.', lines: [[[65, 65], [135, 65], [135, 135], [65, 135], [65, 65]], oval(100, 100, 2)] },
    { say: 'Run lines from the point out through the corners.', lines: [[[65, 65], [10, 10]], [[135, 65], [190, 10]], [[135, 135], [190, 190]], [[65, 135], [10, 190]]] },
    { say: 'Add a door and a window along those lines.', lines: [[[24, 176], [24, 70], [48, 82], [48, 152]], [[153, 82], [178, 70], [178, 122], [153, 118], [153, 82]]] },
  ],
};

const strokes = (name: string, lines: Line[], at: Point, color: string): Obj =>
  createObj('vector', { name, fill: null, stroke: { color, width: 2, dash: 'solid' }, ...fromWorld(lines.map((l): WPath => ({ closed: false, nodes: l.map(([x, y]) => ({ p: { x: at.x + x, y: at.y + y } })) }))) });

export function lessonSheet(name: string, x: number, y: number): Obj[] {
  const steps = LESSONS[name] ?? LESSONS.Cube;
  return steps.flatMap((step, i) => {
    const at = { x: x + i * 230, y };
    const before = steps.slice(0, i).flatMap((s) => s.lines);
    return [
      createObj('rect', { name: `Step ${i + 1}`, x: at.x, y: at.y, width: 210, height: 210, fill: '#ffffff', radius: 8, stroke: { color: '#d9dbe3', width: 1.5, dash: 'solid' } }),
      ...(before.length ? [strokes('Earlier lines', before, at, '#b9bdcb')] : []),
      strokes('New lines', step.lines, at, '#16171c'),
      createObj('text', { name: 'Instruction', x: at.x, y: at.y + 218, width: 210, height: 44, text: textStyle({ content: `${i + 1}. ${step.say}`, size: 13 }) }),
    ];
  });
}
