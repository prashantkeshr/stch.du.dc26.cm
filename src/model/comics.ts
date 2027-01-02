// Comic pages: panel layouts, speed lines and screen tone.
import { createObj } from './factory';
import { fromWorld, type WPath } from './path';
import { random } from './brushEngine';
import type { Box, Obj, Point } from './types';

export const PANELS: [string, string][] = [['four', 'Four panels'], ['rows', 'Three rows'], ['action', 'Action page'], ['six', 'Six panels']];

/** Rows of panels, each row with its share of the height and its panel widths. */
const ROWS: Record<string, [height: number, widths: number[]][]> = {
  four: [[1, [1, 1]], [1, [1, 1]]],
  rows: [[1, [1]], [1, [1]], [1, [1]]],
  action: [[3, [1]], [2, [3, 2]], [2, [1, 1, 1]]],
  six: [[1, [3, 2]], [1, [2, 3]], [1, [1, 1]]],
};

export function comicPanels(layout: string, box: Box, gap = 14): Box[] {
  const rows = ROWS[layout] ?? ROWS.four;
  const unit = (box.height - gap * (rows.length - 1)) / rows.reduce((n, [h]) => n + h, 0);
  let y = box.y;
  return rows.flatMap(([share, widths]) => {
    const height = unit * share, each = (box.width - gap * (widths.length - 1)) / widths.reduce((n, w) => n + w, 0);
    let x = box.x;
    const made = widths.map((w) => { const p = { x, y, width: each * w, height }; x += p.width + gap; return p; });
    y += height + gap;
    return made;
  });
}

const solid = (name: string, paths: Point[][]): Obj =>
  createObj('vector', { name, fill: '#16171c', stroke: null, ...fromWorld(paths.map((p): WPath => ({ closed: true, nodes: p.map((q) => ({ p: q })) }))) });

/** Thin wedges: rushing toward the middle, or streaking sideways. */
export function speedLines(kind: 'focus' | 'side', box: Box): Obj {
  const next = random(11), cx = box.x + box.width / 2, cy = box.y + box.height / 2;
  if (kind === 'side') return solid('Speed lines', Array.from({ length: 36 }, (_, i) => {
    const y = box.y + ((i + next()) / 36) * box.height, start = box.x + next() * box.width * 0.35, end = box.x + box.width * (0.65 + next() * 0.35);
    return [{ x: start, y }, { x: end, y: y - 1 - next() * 2 }, { x: end, y: y + 1 + next() * 2 }];
  }));
  return solid('Focus lines', Array.from({ length: 72 }, (_, i) => {
    const a = ((i + next() * 0.7) / 72) * Math.PI * 2, wide = 0.006 + next() * 0.012, inner = 0.35 + next() * 0.3;
    // Points on the rim of the panel's oval, so nothing sticks out of it.
    const at = (angle: number, k: number) => ({ x: cx + Math.cos(angle) * (box.width / 2) * k, y: cy + Math.sin(angle) * (box.height / 2) * k });
    return [at(a, inner), at(a - wide, 1), at(a + wide, 1)];
  }));
}

/** Rows of offset dots; fading ones shrink toward the bottom. */
export function screenTone(box: Box, spacing: number, fade: boolean): Obj {
  const gap = Math.max(spacing, Math.sqrt((box.width * box.height) / 2800));
  const dots: Point[][] = [];
  for (let row = 0, y = box.y + gap / 2; y < box.y + box.height && dots.length < 3000; y += gap, row++) {
    const r = gap * 0.3 * (fade ? 1 - ((y - box.y) / box.height) * 0.85 : 1);
    for (let x = box.x + gap / 2 + (row % 2) * (gap / 2); x < box.x + box.width - r && dots.length < 3000; x += gap)
      dots.push(Array.from({ length: 6 }, (_, i) => ({ x: x + Math.cos((i * Math.PI) / 3) * r, y: y + Math.sin((i * Math.PI) / 3) * r })));
  }
  return solid('Screen tone', dots);
}
