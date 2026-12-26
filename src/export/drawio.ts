// draw.io (diagrams.net) files. A small reader for the parts we use, so nothing from the file is ever executed.
import { createObj, createPage, textStyle } from '../model/factory';
import { safeColor } from '../model/validate';
import { reroute } from '../model/connect';
import * as cmd from '../store/commands';
import type { Head, Obj, Page } from '../model/types';

const xml = (s: string) => s.replace(/[&<>"\n]/g, (c) => `&#${c.charCodeAt(0)};`);
const decode = (s: string) => s.replace(/&(#x?[0-9a-f]+|\w+);/gi, (all, e: string) => {
  if (e[0] === '#') {
    const code = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : Number(e.slice(1));
    return code <= 0x10ffff ? String.fromCodePoint(code) : '';
  }
  return ({ amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' } as Record<string, string>)[e] ?? all;
});
/** Labels may be HTML; only their words are kept. */
const plain = (value: string) => decode(value.replace(/<br\s*\/?>|<\/(div|p)>/gi, '\n').replace(/<[^>]*>/g, '')).replace(/\n+$/, '').trim();

export function toDrawio(page: Page, images: Record<string, string> = {}): string {
  const cells: string[] = [];
  const paint = (o: Obj) => `fillColor=${o.fill ?? 'none'};strokeColor=${o.stroke?.color ?? 'none'};strokeWidth=${o.stroke?.width ?? 1};` +
    (o.stroke && o.stroke.dash !== 'solid' ? 'dashed=1;' : '');
  for (const o of Object.values(page.objects)) {
    if (o.type === 'group' || o.type === 'path' || !o.visible) continue;
    if (o.type === 'image') {
      // draw.io takes a data address without the ";base64" part inside a style string.
      const src = images[o.assetId ?? '']?.replace(';base64,', ',');
      if (src) cells.push(`<mxCell id="${o.id}" value="" style="shape=image;imageAspect=0;image=${xml(src)};${o.rotation ? `rotation=${o.rotation};` : ''}" vertex="1" parent="1"><mxGeometry x="${o.x}" y="${o.y}" width="${o.width}" height="${o.height}" as="geometry"/></mxCell>`);
      continue;
    }
    const label = xml(o.text?.content ?? (o.type === 'frame' ? o.name : ''));
    if (o.conn) {
      const { a, b, route } = o.conn;
      const style = `${route === 'elbow' ? 'edgeStyle=orthogonalEdgeStyle;' : route === 'curved' ? 'curved=1;' : ''}endArrow=${o.conn.endHead === 'none' ? 'none' : 'classic'};startArrow=${o.conn.startHead === 'none' ? 'none' : 'classic'};${paint(o)}`;
      cells.push(`<mxCell id="${o.id}" value="${label}" style="${style}" edge="1" parent="1"${a.id ? ` source="${a.id}"` : ''}${b.id ? ` target="${b.id}"` : ''}><mxGeometry relative="1" as="geometry"><mxPoint x="${a.x}" y="${a.y}" as="sourcePoint"/><mxPoint x="${b.x}" y="${b.y}" as="targetPoint"/></mxGeometry></mxCell>`);
      continue;
    }
    if (o.type === 'line' || o.type === 'arrow') {
      const p = o.points ?? [[0, 0], [1, 1]];
      const at = (i: number) => `x="${o.x + p[i][0] * o.width}" y="${o.y + p[i][1] * o.height}"`;
      cells.push(`<mxCell id="${o.id}" value="" style="endArrow=${o.type === 'arrow' ? 'classic' : 'none'};${paint(o)}" edge="1" parent="1"><mxGeometry relative="1" as="geometry"><mxPoint ${at(0)} as="sourcePoint"/><mxPoint ${at(p.length - 1)} as="targetPoint"/></mxGeometry></mxCell>`);
      continue;
    }
    const shape = o.type === 'ellipse' ? 'ellipse;' : o.type === 'text' ? 'text;' : o.type === 'polygon' && o.sides === 4 ? 'rhombus;'
      : o.type === 'polygon' && o.sides === 3 ? 'triangle;direction=north;' : o.radius ? 'rounded=1;' : '';
    const style = `${shape}whiteSpace=wrap;${o.type === 'text' ? `fillColor=none;strokeColor=none;fontColor=${o.fill};` : paint(o)}fontSize=${o.text?.size ?? 14};${o.rotation ? `rotation=${o.rotation};` : ''}`;
    cells.push(`<mxCell id="${o.id}" value="${label}" style="${style}" vertex="1" parent="1"><mxGeometry x="${o.x}" y="${o.y}" width="${o.width}" height="${o.height}" as="geometry"/></mxCell>`);
  }
  return `<mxfile host="dhurta-sketch"><diagram name="${xml(page.name)}"><mxGraphModel><root><mxCell id="0"/><mxCell id="1" parent="0"/>${cells.join('')}</root></mxGraphModel></diagram></mxfile>`;
}

interface Cell { a: Record<string, string>; geo: Record<string, string>; points: Record<string, Record<string, string>> }

function readCells(source: string): Cell[] {
  const cells: Cell[] = [];
  let cell: Cell | null = null;
  let wrapper: Record<string, string> | null = null;
  for (const m of source.matchAll(/<(\/?)([\w:]+)((?:\s+[\w:-]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>/g)) {
    const [, closing, tag, raw, selfClosed] = m;
    const a = Object.fromEntries([...raw.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)].map((q) => [q[1], decode(q[2] ?? q[3] ?? '')]));
    if (closing) { if (tag === 'mxCell') cell = null; if (tag === 'object' || tag === 'UserObject') wrapper = null; continue; }
    if (tag === 'object' || tag === 'UserObject') wrapper = a;
    else if (tag === 'mxCell') {
      cell = { a: wrapper ? { id: wrapper.id, value: wrapper.label ?? '', ...a } : a, geo: {}, points: {} };
      cells.push(cell);
      if (selfClosed) cell = null;
    } else if (cell && tag === 'mxGeometry') cell.geo = a;
    else if (cell && tag === 'mxPoint' && a.as) cell.points[a.as] = a;
  }
  return cells.slice(0, 20000);
}

/** Every page of the file, each with its own name. */
export function fromDrawioPages(source: string): Page[] {
  const parts = source.split('</diagram>').filter((p) => p.includes('<mxCell'));
  if (parts.length < 2) return [fromDrawio(source)];
  return parts.slice(0, 30).flatMap((part, i) => {
    try {
      const name = /<diagram[^>]*\sname="([^"]*)"/.exec(part)?.[1];
      return [{ ...fromDrawio(`<mxfile>${part.slice(Math.max(0, part.indexOf('<diagram')))}`), name: (name ? plain(name) : `Page ${i + 1}`).slice(0, 120) }];
    } catch { return []; }
  });
}

export function fromDrawio(source: string): Page {
  if (!/<(mxfile|mxGraphModel)\b/.test(source)) throw new Error('That is not a draw.io diagram.');
  if (!source.includes('<mxCell')) throw new Error('This draw.io file is compressed. In draw.io choose File > Properties and turn Compressed off, then save again.');
  // Only the first page of a multi-page file.
  const first = source.split('</diagram>')[0];
  const cells = readCells(first);
  const byId = new Map(cells.map((c) => [c.a.id, c]));
  const num = (v: string | undefined, d = 0) => (v !== undefined && Number.isFinite(Number(v)) ? Number(v) : d);
  const origin = (c: Cell, seen = new Set<string>()): { x: number; y: number } => {
    const p = byId.get(c.a.parent);
    if (!p || p.a.vertex !== '1' || seen.has(p.a.id)) return { x: 0, y: 0 };
    seen.add(p.a.id);
    const up = origin(p, seen);
    return { x: up.x + num(p.geo.x), y: up.y + num(p.geo.y) };
  };
  const style = (c: Cell) => Object.fromEntries((c.a.style ?? '').split(';').filter(Boolean).map((p) => {
    const i = p.indexOf('=');
    return i < 0 ? [p, '1'] : [p.slice(0, i), p.slice(i + 1)];
  })) as Record<string, string>;
  const color = (v: string | undefined, d: string) => (v === 'none' ? null : safeColor(v, d));

  let page = createPage('Imported');
  const ids = new Map<string, string>();
  const labelOf = new Map<string, string>();
  // A label placed on an edge is its own child cell.
  for (const c of cells) if (c.a.vertex === '1' && byId.get(c.a.parent)?.a.edge === '1') labelOf.set(c.a.parent, plain(c.a.value ?? ''));

  for (const c of cells) {
    if (c.a.vertex !== '1' || byId.get(c.a.parent)?.a.edge === '1') continue;
    const s = style(c), at = origin(c), text = plain(c.a.value ?? '');
    const size = Math.min(200, Math.max(4, num(s.fontSize, 14)));
    const box = { x: at.x + num(c.geo.x), y: at.y + num(c.geo.y), width: Math.max(1, num(c.geo.width, 100)), height: Math.max(1, num(c.geo.height, 60)), rotation: num(s.rotation) };
    const stroke = color(s.strokeColor, '#1c1d21');
    const look = {
      fill: color(s.fillColor, '#ffffff'),
      stroke: stroke ? { color: stroke, width: num(s.strokeWidth, 1), dash: s.dashed === '1' ? ('dashed' as const) : ('solid' as const) } : null,
    };
    const label = text ? { text: textStyle({ content: text, size, align: 'center' }) } : {};
    const o = 'text' in s
      ? createObj('text', { ...box, fill: color(s.fontColor, '#1c1d21') ?? '#1c1d21', text: textStyle({ content: text, size }) })
      : 'ellipse' in s ? createObj('ellipse', { ...box, ...look, ...label })
      : 'rhombus' in s ? createObj('polygon', { ...box, ...look, ...label, sides: 4 })
      : 'triangle' in s ? createObj('polygon', { ...box, ...look, ...label, sides: 3 })
      : createObj('rect', { ...box, ...look, ...label, ...(s.rounded === '1' ? { radius: 8 } : {}) });
    ids.set(c.a.id, o.id);
    page = cmd.addObj(page, o);
  }
  for (const c of cells) {
    if (c.a.edge !== '1') continue;
    const s = style(c), at = origin(c);
    const end = (key: 'source' | 'target') => {
      const id = ids.get(c.a[key]);
      const p = c.points[`${key}Point`];
      return { x: at.x + num(p?.x), y: at.y + num(p?.y), ...(id ? { id, side: 'auto' as const } : {}) };
    };
    const head = (v: string | undefined, d: Head): Head => (v === undefined ? d : v === 'none' ? 'none' : 'arrow');
    const text = plain(c.a.value ?? '') || labelOf.get(c.a.id) || '';
    page = cmd.addObj(page, createObj('connector', {
      conn: {
        a: end('source'), b: end('target'),
        route: s.edgeStyle ? 'elbow' : s.curved === '1' ? 'curved' : 'straight',
        startHead: head(s.startArrow, 'none'), endHead: head(s.endArrow, 'arrow'),
      },
      stroke: { color: color(s.strokeColor, '#1c1d21') ?? '#1c1d21', width: num(s.strokeWidth, 1.5), dash: s.dashed === '1' ? 'dashed' : 'solid' },
      ...(text ? { text: textStyle({ content: text, size: 13, align: 'center' }) } : {}),
    }));
  }
  if (!page.order.length) throw new Error('That draw.io diagram has nothing to import.');
  return reroute(page);
}
