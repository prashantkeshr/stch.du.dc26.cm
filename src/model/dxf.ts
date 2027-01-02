// The plain parts of a text DXF drawing (lines, polylines, circles, arcs, ellipses, splines and words),
// written out as SVG so they come in as editable shapes. Blocks, hatching and dimensions are left out.

type Pairs = [number, string][];
type P = [number, number];
type Item =
  | { kind: 'line'; points: P[]; closed?: boolean }
  | { kind: 'circle'; at: P; r: number }
  | { kind: 'text'; at: P; size: number; words: string };

const MOST = 5000;
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const sweep = (c: P, rx: number, ry: number, tilt: number, from: number, to: number): P[] => {
  const span = to > from ? to - from : to - from + Math.PI * 2;
  const steps = Math.max(2, Math.ceil(span / (Math.PI / 24)));
  return Array.from({ length: steps + 1 }, (_, i) => {
    const t = from + (span * i) / steps, x = Math.cos(t) * rx, y = Math.sin(t) * ry;
    return [c[0] + x * Math.cos(tilt) - y * Math.sin(tilt), c[1] + x * Math.sin(tilt) + y * Math.cos(tilt)];
  });
};

function entities(source: string): { type: string; data: Pairs }[] {
  const lines = source.split(/\r\n|\r|\n/);
  const found: { type: string; data: Pairs }[] = [];
  let inside = false;
  for (let i = 0; i + 1 < lines.length && found.length < MOST * 4; i += 2) {
    const code = Number(lines[i].trim()), value = lines[i + 1].trim();
    if (code === 2 && value === 'ENTITIES') inside = true;
    else if (code === 0 && value === 'ENDSEC') inside = false;
    else if (!inside) continue;
    else if (code === 0) found.push({ type: value, data: [] });
    else found[found.length - 1]?.data.push([code, value]);
  }
  return found;
}

function read(source: string): Item[] {
  const items: Item[] = [];
  let open: { kind: 'line'; points: P[]; closed?: boolean } | null = null;
  for (const { type, data } of entities(source)) {
    const num = (code: number, d = 0) => { const v = Number(data.find((p) => p[0] === code)?.[1] ?? d); return Number.isFinite(v) ? v : d; };
    const all = (code: number) => data.filter((p) => p[0] === code).map((p) => Number(p[1]) || 0);
    const points = (x: number, y: number): P[] => { const ys = all(y); return all(x).map((v, i) => [v, ys[i] ?? 0]); };
    const rad = (d: number) => (d * Math.PI) / 180;
    if (type === 'LINE') items.push({ kind: 'line', points: [[num(10), num(20)], [num(11), num(21)]] });
    else if (type === 'LWPOLYLINE') items.push({ kind: 'line', points: points(10, 20), closed: !!(num(70) & 1) });
    else if (type === 'POLYLINE') open = { kind: 'line', points: [], closed: !!(num(70) & 1) };
    else if (type === 'VERTEX') open?.points.push([num(10), num(20)]);
    else if (type === 'SEQEND') { if (open) items.push(open); open = null; }
    else if (type === 'SPLINE') items.push({ kind: 'line', points: all(11).length > 1 ? points(11, 21) : points(10, 20) });
    else if (type === 'CIRCLE') items.push({ kind: 'circle', at: [num(10), num(20)], r: Math.abs(num(40)) });
    else if (type === 'ARC') items.push({ kind: 'line', points: sweep([num(10), num(20)], num(40), num(40), 0, rad(num(50)), rad(num(51))) });
    else if (type === 'ELLIPSE') {
      const major = Math.hypot(num(11), num(21));
      items.push({ kind: 'line', points: sweep([num(10), num(20)], major, major * num(40, 1), Math.atan2(num(21), num(11)), num(41), num(42, Math.PI * 2)) });
    } else if (type === 'TEXT' || type === 'MTEXT') {
      const words = (data.find((p) => p[0] === 1)?.[1] ?? '').replace(/\\P/g, ' ').replace(/\\[A-Za-z][^;]*;|[{}]/g, '').slice(0, 300);
      if (words) items.push({ kind: 'text', at: [num(10), num(20)], size: num(40, 1), words });
    }
  }
  return items.filter((i) => i.kind !== 'line' || i.points.length > 1).slice(0, MOST);
}

/** An SVG of the drawing, its longer side 800 across. DXF counts upwards, so it is turned over. */
export function dxfToSvg(source: string): string {
  if (source.startsWith('AutoCAD Binary DXF')) throw new Error('That is a binary DXF. Save it as a text (ASCII) DXF and try again.');
  const items = read(source);
  if (!items.length) throw new Error('No lines, curves or words were found in that DXF.');
  const marks = items.flatMap((i): P[] => (i.kind === 'line' ? i.points : i.kind === 'circle' ? [[i.at[0] - i.r, i.at[1] - i.r], [i.at[0] + i.r, i.at[1] + i.r]] : [i.at]));
  let left = Infinity, right = -Infinity, bottom = Infinity, top = -Infinity;
  for (const [x, y] of marks) { left = Math.min(left, x); right = Math.max(right, x); bottom = Math.min(bottom, y); top = Math.max(top, y); }
  const k = 800 / (Math.max(right - left, top - bottom) || 1);
  const r = (v: number) => Math.round(v * 100) / 100;
  const X = (x: number) => r((x - left) * k), Y = (y: number) => r((top - y) * k);
  const pen = 'fill="none" stroke="#1c1d21" stroke-width="1.5"';
  const body = items.map((i) => {
    if (i.kind === 'circle') return `<circle cx="${X(i.at[0])}" cy="${Y(i.at[1])}" r="${r(i.r * k)}" ${pen}/>`;
    if (i.kind === 'text') return `<text x="${X(i.at[0])}" y="${Y(i.at[1])}" font-size="${Math.max(8, r(i.size * k))}" fill="#1c1d21">${esc(i.words)}</text>`;
    if (i.points.length === 2 && !i.closed) return `<line x1="${X(i.points[0][0])}" y1="${Y(i.points[0][1])}" x2="${X(i.points[1][0])}" y2="${Y(i.points[1][1])}" ${pen}/>`;
    return `<${i.closed ? 'polygon' : 'polyline'} points="${i.points.map(([x, y]) => `${X(x)},${Y(y)}`).join(' ')}" ${pen}/>`;
  }).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${r((right - left) * k)} ${r((top - bottom) * k)}">${body}</svg>`;
}
