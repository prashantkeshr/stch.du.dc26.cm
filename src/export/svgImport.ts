// Turns an SVG drawing into editable objects. Works on a plain element tree so it needs no browser.
import { createObj, textStyle } from '../model/factory';
import { safeColor } from '../model/validate';
import type { Obj, PathNode, SubPath } from '../model/types';

export interface El { tag: string; attrs: Record<string, string>; children: El[]; text: string }
type P = [number, number];
type M = [number, number, number, number, number, number];
export interface Node { p: P; in?: P; out?: P }
export interface Sub { nodes: Node[]; closed: boolean }

const MAX_OBJECTS = 3000;
/** The colour names that drawing tools actually write. */
const NAMED: Record<string, string> = {
  black: '#000000', white: '#ffffff', red: '#ff0000', green: '#008000', lime: '#00ff00', blue: '#0000ff', yellow: '#ffff00', cyan: '#00ffff', aqua: '#00ffff',
  magenta: '#ff00ff', fuchsia: '#ff00ff', gray: '#808080', grey: '#808080', silver: '#c0c0c0', maroon: '#800000', olive: '#808000', navy: '#000080', teal: '#008080',
  purple: '#800080', orange: '#ffa500', pink: '#ffc0cb', brown: '#a52a2a', gold: '#ffd700', darkgray: '#a9a9a9', lightgray: '#d3d3d3', darkblue: '#00008b',
  darkgreen: '#006400', darkred: '#8b0000', lightblue: '#add8e6', lightgreen: '#90ee90', indigo: '#4b0082', violet: '#ee82ee', crimson: '#dc143c', tomato: '#ff6347',
};
const num = (v: string | undefined, fallback = 0) => { const n = parseFloat(v ?? ''); return Number.isFinite(n) ? n : fallback; };

/** An elliptical arc as cubic curves (the SVG centre parameterisation). */
function arcCurves(a: P, rx: number, ry: number, phi: number, large: number, sweep: number, b: P): [P, P, P][] {
  rx = Math.abs(rx); ry = Math.abs(ry);
  if (!rx || !ry || (a[0] === b[0] && a[1] === b[1])) return [[a, b, b]];
  const c = Math.cos((phi * Math.PI) / 180), s = Math.sin((phi * Math.PI) / 180);
  const dx = (a[0] - b[0]) / 2, dy = (a[1] - b[1]) / 2;
  const x = c * dx + s * dy, y = -s * dx + c * dy;
  const grow = Math.sqrt(Math.max(1, (x * x) / (rx * rx) + (y * y) / (ry * ry)));
  rx *= grow; ry *= grow;
  const den = rx * rx * y * y + ry * ry * x * x;
  const k = (large === sweep ? -1 : 1) * Math.sqrt(Math.max(0, (rx * rx * ry * ry - den) / den));
  const cx1 = (k * rx * y) / ry, cy1 = (-k * ry * x) / rx;
  const cx = c * cx1 - s * cy1 + (a[0] + b[0]) / 2, cy = s * cx1 + c * cy1 + (a[1] + b[1]) / 2;
  const angle = (ux: number, uy: number) => Math.atan2(uy, ux);
  const t0 = angle((x - cx1) / rx, (y - cy1) / ry);
  let d = angle((-x - cx1) / rx, (-y - cy1) / ry) - t0;
  if (!sweep && d > 0) d -= Math.PI * 2;
  if (sweep && d < 0) d += Math.PI * 2;
  const parts = Math.max(1, Math.ceil(Math.abs(d) / (Math.PI / 2) - 1e-6));
  const step = d / parts, h = (4 / 3) * Math.tan(step / 4);
  const point = (t: number): P => [cx + rx * Math.cos(t) * c - ry * Math.sin(t) * s, cy + rx * Math.cos(t) * s + ry * Math.sin(t) * c];
  const slope = (t: number): P => [-rx * Math.sin(t) * c - ry * Math.cos(t) * s, -rx * Math.sin(t) * s + ry * Math.cos(t) * c];
  return Array.from({ length: parts }, (_, i) => {
    const u = t0 + step * i, v = u + step;
    const p = point(u), q = point(v), dp = slope(u), dq = slope(v);
    return [[p[0] + h * dp[0], p[1] + h * dp[1]], [q[0] - h * dq[0], q[1] - h * dq[1]], i === parts - 1 ? b : q] as [P, P, P];
  });
}

/** Path data as anchors with handles. */
export function pathData(d: string): Sub[] {
  const tokens = d.match(/[a-zA-Z]|[-+]?(?:\d*\.\d+|\d+\.?)(?:[eE][-+]?\d+)?/g) ?? [];
  const subs: Sub[] = [];
  let sub: Sub | null = null, i = 0, cmd = '';
  let at: P = [0, 0], start: P = [0, 0];
  let lastC: P | null = null, lastQ: P | null = null;
  const next = () => Number(tokens[i++]);
  // Arc flags may be written without spaces ("01"), so take one digit at a time.
  const flag = () => {
    const t = tokens[i];
    if (t && t.length > 1 && /^[01]/.test(t)) { tokens[i] = t.slice(1); return Number(t[0]); }
    return next();
  };
  const open = () => (sub ??= (subs.push({ nodes: [{ p: at }], closed: false }), subs[subs.length - 1]));
  const lineTo = (p: P) => { open().nodes.push({ p }); at = p; };
  const curveTo = (a: P, b: P, p: P) => {
    const nodes = open().nodes;
    nodes[nodes.length - 1].out = a;
    nodes.push({ p, in: b });
    at = p;
  };
  const quadTo = (q: P, p: P) => {
    const from = at;
    curveTo([from[0] + (2 / 3) * (q[0] - from[0]), from[1] + (2 / 3) * (q[1] - from[1])], [p[0] + (2 / 3) * (q[0] - p[0]), p[1] + (2 / 3) * (q[1] - p[1])], p);
  };
  while (i < tokens.length && subs.length < 500) {
    if (/[a-zA-Z]/.test(tokens[i])) cmd = tokens[i++];
    else if (!cmd || cmd === 'z' || cmd === 'Z') { i++; continue; }
    const rel = cmd !== cmd.toUpperCase(), C = cmd.toUpperCase();
    const pt = (): P => { const x = next(), y = next(); return rel ? [at[0] + x, at[1] + y] : [x, y]; };
    let keepC: P | null = null, keepQ: P | null = null;
    if (C === 'M') { at = pt(); start = at; sub = null; open(); cmd = rel ? 'l' : 'L'; }
    else if (C === 'L') lineTo(pt());
    else if (C === 'H') { const x = next(); lineTo([rel ? at[0] + x : x, at[1]]); }
    else if (C === 'V') { const y = next(); lineTo([at[0], rel ? at[1] + y : y]); }
    else if (C === 'C' || C === 'S') {
      const a: P = C === 'C' ? pt() : lastC ? [2 * at[0] - lastC[0], 2 * at[1] - lastC[1]] : at;
      const b = pt(), p = pt();
      keepC = b;
      curveTo(a, b, p);
    } else if (C === 'Q' || C === 'T') {
      const q: P = C === 'Q' ? pt() : lastQ ? [2 * at[0] - lastQ[0], 2 * at[1] - lastQ[1]] : at;
      const p = pt();
      keepQ = q;
      quadTo(q, p);
    } else if (C === 'A') {
      const rx = next(), ry = next(), phi = next(), large = flag(), sweep = flag();
      const p = pt();
      for (const [a, b, to] of arcCurves(at, rx, ry, phi, large, sweep, p)) curveTo(a, b, to);
    } else if (C === 'Z') {
      const s = sub as Sub | null;
      if (s) {
        const first = s.nodes[0], last = s.nodes[s.nodes.length - 1];
        // A closing point drawn onto the start is the same anchor.
        if (s.nodes.length > 1 && Math.hypot(first.p[0] - last.p[0], first.p[1] - last.p[1]) < 1e-6) { first.in = last.in; s.nodes.pop(); }
        s.closed = true;
      }
      at = start;
      sub = null;
    } else i++;
    lastC = keepC;
    lastQ = keepQ;
  }
  return subs.filter((s) => s.nodes.length > 1 && s.nodes.every((n) => n.p.every(Number.isFinite)));
}

const mul = (a: M, b: M): M => [
  a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3],
  a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5],
];
const apply = (m: M, p: P): P => [m[0] * p[0] + m[2] * p[1] + m[4], m[1] * p[0] + m[3] * p[1] + m[5]];

function transform(source: string | undefined): M {
  let m: M = [1, 0, 0, 1, 0, 0];
  for (const [, name, args] of (source ?? '').matchAll(/(\w+)\s*\(([^)]*)\)/g)) {
    const v = (args.match(/[-+]?(?:\d*\.\d+|\d+\.?)(?:e[-+]?\d+)?/gi) ?? []).map(Number);
    const rad = ((v[0] ?? 0) * Math.PI) / 180;
    if (name === 'matrix' && v.length === 6) m = mul(m, v as M);
    else if (name === 'translate') m = mul(m, [1, 0, 0, 1, v[0] ?? 0, v[1] ?? 0]);
    else if (name === 'scale') m = mul(m, [v[0] ?? 1, 0, 0, v[1] ?? v[0] ?? 1, 0, 0]);
    else if (name === 'rotate') {
      const turn: M = [Math.cos(rad), Math.sin(rad), -Math.sin(rad), Math.cos(rad), 0, 0];
      m = v.length > 2 ? mul(mul(mul(m, [1, 0, 0, 1, v[1], v[2]]), turn), [1, 0, 0, 1, -v[1], -v[2]]) : mul(m, turn);
    } else if (name === 'skewX') m = mul(m, [1, 0, Math.tan(rad), 1, 0, 0]);
    else if (name === 'skewY') m = mul(m, [1, Math.tan(rad), 0, 1, 0, 0]);
  }
  return m;
}

const INHERITED = ['fill', 'stroke', 'stroke-width', 'stroke-dasharray', 'font-size', 'font-family', 'font-weight', 'font-style', 'text-anchor'] as const;
type Style = Record<string, string>;

const styleOf = (el: El): Style => ({
  ...el.attrs,
  ...Object.fromEntries((el.attrs.style ?? '').split(';').map((d) => d.split(':').map((s) => s.trim())).filter((d) => d.length === 2)),
});

const ellipsePath = (cx: number, cy: number, rx: number, ry: number) =>
  `M${cx - rx} ${cy}A${rx} ${ry} 0 0 1 ${cx + rx} ${cy}A${rx} ${ry} 0 0 1 ${cx - rx} ${cy}Z`;

function outline(el: El, a: Style): string {
  if (el.tag === 'path') return a.d ?? '';
  if (el.tag === 'line') return `M${num(a.x1)} ${num(a.y1)}L${num(a.x2)} ${num(a.y2)}`;
  if (el.tag === 'polyline' || el.tag === 'polygon') {
    const v = (a.points ?? '').match(/[-+]?(?:\d*\.\d+|\d+\.?)(?:e[-+]?\d+)?/gi) ?? [];
    return v.length >= 4 ? `M${v.slice(0, v.length - (v.length % 2)).join(' ')}${el.tag === 'polygon' ? 'Z' : ''}` : '';
  }
  if (el.tag === 'rect') {
    const x = num(a.x), y = num(a.y), w = num(a.width), h = num(a.height);
    return `M${x} ${y}h${w}v${h}h${-w}Z`;
  }
  if (el.tag === 'circle') return ellipsePath(num(a.cx), num(a.cy), num(a.r), num(a.r));
  if (el.tag === 'ellipse') return ellipsePath(num(a.cx), num(a.cy), num(a.rx), num(a.ry));
  return '';
}

/** Anchors become positions inside the box that holds all of them. */
function vector(subs: Sub[], over: Partial<Obj>): Obj | null {
  const all = subs.flatMap((s) => s.nodes.flatMap((n) => [n.p, n.in, n.out].filter((p): p is P => !!p)));
  const anchors = subs.flatMap((s) => s.nodes.map((n) => n.p));
  if (!anchors.length || !all.every((p) => p.every(Number.isFinite))) return null;
  const xs = anchors.map((p) => p[0]), ys = anchors.map((p) => p[1]);
  const x = Math.min(...xs), y = Math.min(...ys), width = Math.max(...xs) - x || 1, height = Math.max(...ys) - y || 1;
  const u = (p: P): P => [(p[0] - x) / width, (p[1] - y) / height];
  const paths: SubPath[] = subs.map((s) => ({
    closed: s.closed,
    nodes: s.nodes.map((n): PathNode => ({ u: u(n.p)[0], v: u(n.p)[1], ...(n.in ? { in: u(n.in) } : {}), ...(n.out ? { out: u(n.out) } : {}) })),
  }));
  return createObj('vector', { ...over, x, y, width, height, paths });
}

export function svgShapes(root: El): Obj[] {
  const gradients = new Map<string, string>();
  const scan = (el: El) => {
    if (el.tag.endsWith('Gradient') && el.attrs.id) {
      const stop = el.children.find((c) => c.tag === 'stop');
      if (stop) gradients.set(el.attrs.id, styleOf(stop)['stop-color'] ?? '#000000');
    }
    el.children.forEach(scan);
  };
  scan(root);
  const colour = (v: string | undefined, fallback: string | null): string | null => {
    if (v === undefined) return fallback;
    const ref = v.match(/^url\(\s*['"]?#([^'")]+)/);
    const raw = ref ? gradients.get(ref[1]) : v === 'currentColor' ? '#000000' : v;
    return safeColor(NAMED[raw?.trim().toLowerCase() ?? ''] ?? raw, null);
  };
  const out: Obj[] = [];
  const walk = (el: El, m: M, inherited: Style) => {
    if (out.length >= MAX_OBJECTS || ['defs', 'clipPath', 'mask', 'pattern', 'symbol', 'marker', 'style', 'title', 'desc', 'metadata'].includes(el.tag)) return;
    const own = styleOf(el);
    if (own.display === 'none' || own.visibility === 'hidden') return;
    const a: Style = { ...inherited, ...own };
    const here = mul(m, transform(el.attrs.transform));
    const k = Math.sqrt(Math.abs(here[0] * here[3] - here[1] * here[2])) || 1;
    const upright = !here[1] && !here[2] && here[0] > 0 && here[3] > 0;
    const stroke = colour(a.stroke, null);
    const look: Partial<Obj> = {
      fill: el.tag === 'line' ? null : colour(a.fill, '#000000'),
      stroke: stroke ? { color: stroke, width: +(num(a['stroke-width'], 1) * k).toFixed(2), dash: a['stroke-dasharray'] && a['stroke-dasharray'] !== 'none' ? 'dashed' : 'solid' } : null,
      opacity: Math.min(1, Math.max(0, num(own.opacity, 1) * num(inherited.opacity, 1))),
    };
    const box = (x: number, y: number, w: number, h: number) => {
      const p = apply(here, [x, y]);
      return { x: p[0], y: p[1], width: w * here[0], height: h * here[3] };
    };
    if (el.tag === 'text') {
      const content = [el.text, ...el.children.map((c) => c.text)].join('').replace(/\s+/g, ' ').trim();
      if (content) {
        const size = num(a['font-size'], 16) * k;
        const anchor = a['text-anchor'];
        const width = Math.max(20, content.length * size * 0.62);
        const p = apply(here, [num(a.x), num(a.y)]);
        out.push(createObj('text', {
          x: p[0] - (anchor === 'middle' ? width / 2 : anchor === 'end' ? width : 0), y: p[1] - size, width, height: size * 1.3,
          fill: look.fill ?? '#000000', opacity: look.opacity,
          text: textStyle({
            content, size: Math.round(size), align: anchor === 'middle' ? 'center' : anchor === 'end' ? 'right' : 'left',
            weight: a['font-weight'] === 'bold' || num(a['font-weight']) >= 600 ? 700 : 400, italic: a['font-style'] === 'italic',
          }),
        }));
      }
      return;
    }
    if (upright && el.tag === 'rect' && num(a.width) > 0 && num(a.height) > 0) {
      out.push(createObj('rect', { ...look, ...box(num(a.x), num(a.y), num(a.width), num(a.height)), radius: num(a.rx) * here[0] || undefined }));
    } else if (upright && (el.tag === 'circle' || el.tag === 'ellipse')) {
      const rx = num(el.tag === 'circle' ? a.r : a.rx), ry = num(el.tag === 'circle' ? a.r : a.ry);
      if (rx > 0 && ry > 0) out.push(createObj('ellipse', { ...look, ...box(num(a.cx) - rx, num(a.cy) - ry, rx * 2, ry * 2) }));
    } else {
      const subs = pathData(outline(el, a)).map((s) => ({
        closed: s.closed,
        nodes: s.nodes.map((n) => ({ p: apply(here, n.p), in: n.in && apply(here, n.in), out: n.out && apply(here, n.out) })),
      }));
      const made = vector(subs, look);
      if (made) out.push(made);
    }
    const pass = Object.fromEntries(INHERITED.filter((key) => a[key] !== undefined).map((key) => [key, a[key]]));
    for (const child of el.children) walk(child, here, { ...pass, opacity: String(look.opacity) });
  };
  walk(root, [1, 0, 0, 1, 0, 0], {});
  return out;
}

/** Reads an SVG file in the browser. Nothing in it is ever run or loaded. */
export function parseSvg(source: string): El {
  const doc = new DOMParser().parseFromString(source, 'image/svg+xml');
  if (doc.querySelector('parsererror') || doc.documentElement.localName !== 'svg') throw new Error('That file is not a readable SVG.');
  const read = (e: Element): El => ({
    tag: e.localName,
    attrs: Object.fromEntries([...e.attributes].map((a) => [a.name, a.value])),
    children: [...e.children].map(read),
    text: [...e.childNodes].filter((c) => c.nodeType === 3).map((c) => c.textContent).join(''),
  });
  return read(doc.documentElement);
}
