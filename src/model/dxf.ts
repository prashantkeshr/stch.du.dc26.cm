// The drawn parts of a text DXF (lines, polylines, circles, arcs, ellipses, splines, words, blocks,
// dimensions and hatched areas), written out as SVG so they come in as editable shapes.

type Pairs = [number, string][];
type P = [number, number];
type Item =
  | { kind: 'line'; points: P[]; closed?: boolean; filled?: boolean }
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

type Entity = { type: string; data: Pairs };
type Block = { base: P; list: Entity[] };

/** What is drawn, and the named blocks that can be placed in it. */
function entities(source: string): { drawn: Entity[]; blocks: Map<string, Block> } {
  const lines = source.split(/\r\n|\r|\n/);
  const drawn: Entity[] = [];
  const blocks = new Map<string, Block>();
  const heads: Entity[] = [];
  let section = '', into: Entity[] | null = null, count = 0;
  for (let i = 0; i + 1 < lines.length && count < MOST * 8; i += 2) {
    const code = Number(lines[i].trim()), value = lines[i + 1].trim();
    if (code === 2 && (value === 'ENTITIES' || value === 'BLOCKS') && !section) section = value;
    else if (code === 0 && value === 'ENDSEC') { section = ''; into = null; }
    else if (!section) continue;
    else if (code !== 0) into?.[into.length - 1]?.data.push([code, value]);
    else if (section === 'BLOCKS' && value === 'BLOCK') { into = heads; into.push({ type: value, data: [] }); }
    else if (section === 'BLOCKS' && value === 'ENDBLK') into = null;
    else {
      // The first entity after a block's heading starts that block's own list.
      if (section === 'BLOCKS' && into === heads) {
        const head = heads[heads.length - 1], get = (c: number) => head.data.find((p) => p[0] === c)?.[1];
        const block: Block = { base: [Number(get(10)) || 0, Number(get(20)) || 0], list: [] };
        blocks.set(get(2) ?? '', block);
        into = block.list;
      }
      if (section === 'ENTITIES') into = drawn;
      into?.push({ type: value, data: [] });
      count++;
    }
  }
  return { drawn, blocks };
}

const reader = (data: Pairs) => (code: number, d = 0) => {
  const v = Number(data.find((p) => p[0] === code)?.[1] ?? d);
  return Number.isFinite(v) ? v : d;
};
const rad = (d: number) => (d * Math.PI) / 180;

/** The outlines of a hatched area: each boundary is a polyline, or a run of line and arc edges. */
function hatch(data: Pairs): Item[] {
  let i = data.findIndex((p) => p[0] === 91);
  if (i < 0) return [];
  const solid = data.some((p) => p[0] === 2 && p[1] === 'SOLID');
  const paths = Number(data[i][1]) || 0;
  const out: Item[] = [];
  const next = (code: number) => {
    while (++i < data.length) if (data[i][0] === code) return Number(data[i][1]) || 0;
    return 0;
  };
  for (let path = 0; path < Math.min(paths, 200) && i < data.length; path++) {
    const points: P[] = [];
    if (next(92) & 2) {
      const count = next(93);
      for (let v = 0; v < Math.min(count, MOST) && i < data.length; v++) points.push([next(10), next(20)]);
    } else {
      const count = next(93);
      for (let e = 0; e < Math.min(count, MOST) && i < data.length; e++) {
        const kind = next(72);
        if (kind === 1) points.push([next(10), next(20)], [next(11), next(21)]);
        else if (kind === 2) {
          const c: P = [next(10), next(20)], r = next(40), from = next(50), to = next(51), ccw = next(73);
          const arc = ccw ? sweep(c, r, r, 0, rad(from), rad(to)) : sweep(c, r, r, 0, rad(-to), rad(-from)).reverse();
          points.push(...arc);
        } else break;
      }
    }
    if (points.length > 2) out.push({ kind: 'line', points, closed: true, filled: solid });
  }
  return out;
}

function one({ type, data }: Entity): Item[] {
  const num = reader(data);
  const all = (code: number) => data.filter((p) => p[0] === code).map((p) => Number(p[1]) || 0);
  const points = (x: number, y: number): P[] => { const ys = all(y); return all(x).map((v, i) => [v, ys[i] ?? 0]); };
  if (type === 'LINE') return [{ kind: 'line', points: [[num(10), num(20)], [num(11), num(21)]] }];
  if (type === 'LWPOLYLINE') return [{ kind: 'line', points: points(10, 20), closed: !!(num(70) & 1) }];
  if (type === 'SPLINE') return [{ kind: 'line', points: all(11).length > 1 ? points(11, 21) : points(10, 20) }];
  if (type === 'CIRCLE') return [{ kind: 'circle', at: [num(10), num(20)], r: Math.abs(num(40)) }];
  if (type === 'ARC') return [{ kind: 'line', points: sweep([num(10), num(20)], num(40), num(40), 0, rad(num(50)), rad(num(51))) }];
  if (type === 'ELLIPSE') {
    const major = Math.hypot(num(11), num(21));
    return [{ kind: 'line', points: sweep([num(10), num(20)], major, major * num(40, 1), Math.atan2(num(21), num(11)), num(41), num(42, Math.PI * 2)) }];
  }
  if (type === 'SOLID') {
    // The third and fourth corners are stored the other way round.
    return [{ kind: 'line', points: [[num(10), num(20)], [num(11), num(21)], [num(13, num(12)), num(23, num(22))], [num(12), num(22)]], closed: true, filled: true }];
  }
  if (type === 'HATCH') return hatch(data);
  if (type === 'TEXT' || type === 'MTEXT' || type === 'ATTRIB') {
    const words = (data.find((p) => p[0] === 1)?.[1] ?? '').replace(/\\P/g, ' ').replace(/\\[A-Za-z][^;]*;|[{}]/g, '').slice(0, 300);
    return words ? [{ kind: 'text', at: [num(10), num(20)], size: num(40, 1), words }] : [];
  }
  return [];
}

function read(source: string): Item[] {
  const { drawn, blocks } = entities(source);
  const items: Item[] = [];
  /** Adds a list of entities, moved into place. Blocks may hold blocks, so the depth is limited. */
  const add = (list: Entity[], move: (p: P) => P, scale: number, depth: number) => {
    let open: { points: P[]; closed: boolean } | null = null;
    const put = (item: Item) => {
      if (items.length >= MOST) return;
      if (item.kind === 'line') items.push({ ...item, points: item.points.map(move) });
      else if (item.kind === 'circle') items.push({ ...item, at: move(item.at), r: item.r * scale });
      else items.push({ ...item, at: move(item.at), size: item.size * scale });
    };
    for (const entity of list) {
      if (items.length >= MOST) return;
      const { type, data } = entity, num = reader(data);
      if (type === 'POLYLINE') open = { points: [], closed: !!(num(70) & 1) };
      else if (type === 'VERTEX') open?.points.push([num(10), num(20)]);
      else if (type === 'SEQEND') { if (open) put({ kind: 'line', ...open }); open = null; }
      else if (type === 'INSERT' || type === 'DIMENSION') {
        const block = blocks.get(data.find((p) => p[0] === 2)?.[1] ?? '');
        if (!block || depth > 8) continue;
        // A dimension's block is already drawn where it belongs.
        if (type === 'DIMENSION') { add(block.list, move, scale, depth + 1); continue; }
        const sx = num(41, 1), sy = num(42, 1), turn = rad(num(50)), at: P = [num(10), num(20)];
        add(block.list, (p) => {
          const x = (p[0] - block.base[0]) * sx, y = (p[1] - block.base[1]) * sy;
          return move([at[0] + x * Math.cos(turn) - y * Math.sin(turn), at[1] + x * Math.sin(turn) + y * Math.cos(turn)]);
        }, scale * Math.abs(sx), depth + 1);
      } else one(entity).forEach(put);
    }
  };
  add(drawn, (p) => p, 1, 0);
  return items.filter((i) => i.kind !== 'line' || i.points.length > 1);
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
  // Hatched areas go underneath, so their outlines and the words stay on top.
  const filled = (i: Item) => i.kind === 'line' && !!i.filled;
  const body = [...items.filter(filled), ...items.filter((i) => !filled(i))].map((i) => {
    if (i.kind === 'circle') return `<circle cx="${X(i.at[0])}" cy="${Y(i.at[1])}" r="${r(i.r * k)}" ${pen}/>`;
    if (i.kind === 'text') return `<text x="${X(i.at[0])}" y="${Y(i.at[1])}" font-size="${Math.max(8, r(i.size * k))}" fill="#1c1d21">${esc(i.words)}</text>`;
    if (i.points.length === 2 && !i.closed) return `<line x1="${X(i.points[0][0])}" y1="${Y(i.points[0][1])}" x2="${X(i.points[1][0])}" y2="${Y(i.points[1][1])}" ${pen}/>`;
    return `<${i.closed ? 'polygon' : 'polyline'} points="${i.points.map(([x, y]) => `${X(x)},${Y(y)}`).join(' ')}" ${i.filled ? 'fill="#c9cbd3" stroke="#1c1d21" stroke-width="0.5"' : pen}/>`;
  }).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${r((right - left) * k)} ${r((top - bottom) * k)}">${body}</svg>`;
}
