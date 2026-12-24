import type { Box, Point } from './types';

interface End { p: Point; dir: Point }
const STUB = 20;

/** Removes repeated and collinear points. */
export function tidy(pts: Point[]): Point[] {
  const out: Point[] = [];
  for (const p of pts) {
    const b = out[out.length - 1];
    if (b && Math.abs(b.x - p.x) < 0.01 && Math.abs(b.y - p.y) < 0.01) continue;
    const a = out[out.length - 2];
    if (a && ((Math.abs(a.x - b.x) < 0.01 && Math.abs(b.x - p.x) < 0.01) || (Math.abs(a.y - b.y) < 0.01 && Math.abs(b.y - p.y) < 0.01))) out.pop();
    out.push(p);
  }
  return out;
}

/** Right-angled path between two anchors. */
export function route(a: End, b: End, _ends: Box[], _others: Box[]): Point[] {
  const a1 = { x: a.p.x + a.dir.x * STUB, y: a.p.y + a.dir.y * STUB };
  const b1 = { x: b.p.x + b.dir.x * STUB, y: b.p.y + b.dir.y * STUB };
  const ah = Math.abs(a.dir.x) > Math.abs(a.dir.y), bh = Math.abs(b.dir.x) > Math.abs(b.dir.y);
  let mid: Point[];
  if (ah && bh) { const x = (a1.x + b1.x) / 2; mid = [{ x, y: a1.y }, { x, y: b1.y }]; }
  else if (!ah && !bh) { const y = (a1.y + b1.y) / 2; mid = [{ x: a1.x, y }, { x: b1.x, y }]; }
  else mid = [ah ? { x: b1.x, y: a1.y } : { x: a1.x, y: b1.y }];
  return tidy([a.p, a1, ...mid, b1, b.p]);
}
