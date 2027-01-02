import { cleanLook } from './develop';
import { BLENDS as LAYER_BLENDS } from './layers';
import type { Pin } from './types';
import { isPaper, isPattern } from './patterns';
import { createObj, textStyle, uid } from './factory';
import { OVERRIDABLE } from './components';
import { SHAPE_DEFS } from './shapes';
import { ADJUSTMENTS } from './image';
import { MAX_COLS, MAX_ROWS } from './table';
import { ENTRANCES, TRANSITIONS } from './motion';
import { safeUrl } from './links';
import { BLENDS, SCHEMA, type AssetMeta, type Conn, type ConnEnd, type Doc, type Gradient, type Head, type Obj, type ObjType, type Page, type Side, type SubPath } from './types';

const TYPES: ObjType[] = ['rect', 'ellipse', 'polygon', 'star', 'line', 'arrow', 'path', 'text', 'image', 'frame', 'group', 'connector', 'vector'];

type Raw = Record<string, unknown>;
const isObj = (v: unknown): v is Raw => !!v && typeof v === 'object' && !Array.isArray(v);
const num = (v: unknown, d: number, lo = -1e7, hi = 1e7) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d;
const str = (v: unknown, d: string, max = 500) => (typeof v === 'string' ? v.slice(0, max) : d);
/** Colours are limited to hex and rgb/hsl so they are safe to write into SVG and CSS. */
export const safeColor = (v: unknown, d: string | null): string | null =>
  v === null ? null
    : typeof v === 'string' && /^(#[0-9a-f]{3,8}|(rgb|hsl)a?\([\d\s.,%/-]+\)|transparent)$/i.test(v) ? v : d;
const oneOf = <T extends string>(v: unknown, list: T[], d: T): T => (list.includes(v as T) ? (v as T) : d);

const HEADS: Head[] = ['none', 'arrow', 'triangle', 'triangle-filled', 'diamond', 'diamond-filled', 'circle', 'one', 'many'];

const curvePoints = (raw: unknown) => (Array.isArray(raw) && raw.length
  ? { curve: raw.slice(0, 16).filter(isObj).map((p: Raw) => ({ x: num(p.x, 128, 0, 255), y: num(p.y, 128, 0, 255) })) }
  : {});
const extraAdjust = (a: Raw) => Object.fromEntries(([['hue', -180, 180], ['black', 0, 254], ['white', 1, 255], ['gamma', 0.1, 10], ['shadows', -100, 100], ['midtones', -100, 100], ['highlights', -100, 100]] as const)
  .flatMap(([k, lo, hi]) => (typeof a[k] === 'number' ? [[k, num(a[k], 0, lo, hi)]] : [])));
function layerStyle(s: Raw) {
  const ink = (v: unknown) => safeColor(v, '#000000') ?? '#000000';
  return {
    ...(isObj(s.stroke) ? { stroke: { color: ink(s.stroke.color), width: num(s.stroke.width, 2, 0, 100) } } : {}),
    ...(isObj(s.shadow) ? { shadow: { color: ink(s.shadow.color), x: num(s.shadow.x, 0, -200, 200), y: num(s.shadow.y, 0, -200, 200), blur: num(s.shadow.blur, 0, 0, 100) } } : {}),
    ...(isObj(s.glow) ? { glow: { color: ink(s.glow.color), blur: num(s.glow.blur, 4, 0, 100) } } : {}),
    ...(isObj(s.bevel) ? { bevel: { size: num(s.bevel.size, 2, 1, 50) } } : {}),
  };
}

function cleanConn(raw: unknown): Conn {
  const c: Raw = isObj(raw) ? raw : {};
  const end = (v: unknown): ConnEnd => {
    const e: Raw = isObj(v) ? v : {};
    return {
      x: num(e.x, 0), y: num(e.y, 0),
      ...(typeof e.id === 'string' ? { id: e.id, side: oneOf<Side>(e.side, ['auto', 't', 'r', 'b', 'l'], 'auto') } : {}),
    };
  };
  return {
    a: end(c.a), b: end(c.b),
    route: oneOf<Conn['route']>(c.route, ['straight', 'elbow', 'curved'], 'straight'),
    ...(isObj(c.via) ? { via: { dx: num(c.via.dx, 0), dy: num(c.via.dy, 0) } } : {}),
    startHead: oneOf<Head>(c.startHead, HEADS, 'none'),
    endHead: oneOf<Head>(c.endHead, HEADS, 'none'),
  };
}

function cleanGradient(g: Raw): Gradient {
  const stops = (Array.isArray(g.stops) ? g.stops : []).slice(0, 16).filter(isObj)
    .map((s) => ({ at: Math.min(1, Math.max(0, num(s.at, 0))), color: safeColor(s.color, null) ?? '#000000' }))
    .sort((a, b) => a.at - b.at);
  while (stops.length < 2) stops.push({ at: stops.length, color: '#000000' });
  return { type: oneOf<Gradient['type']>(g.type, ['linear', 'radial', 'conic'], 'linear'), angle: num(g.angle, 0), stops };
}

function cleanPaths(raw: unknown): SubPath[] {
  const handle = (v: unknown): [number, number] | undefined => (Array.isArray(v) ? [num(v[0], 0), num(v[1], 0)] : undefined);
  return (Array.isArray(raw) ? raw : []).slice(0, 500).filter(isObj).map((p) => ({
    closed: p.closed === true,
    nodes: (Array.isArray(p.nodes) ? p.nodes : []).slice(0, 5000).filter(isObj).map((n) => ({
      u: num(n.u, 0), v: num(n.v, 0),
      ...(handle(n.in) ? { in: handle(n.in) } : {}),
      ...(handle(n.out) ? { out: handle(n.out) } : {}),
    })),
  }));
}

function cleanObj(raw: Raw, id: string): Obj {
  // Unknown types keep every original field so a newer file survives a round trip.
  const known = TYPES.includes(raw.type as ObjType);
  const type = (known ? raw.type : str(raw.type, 'unknown', 40)) as ObjType;
  const base = createObj(known ? type : 'rect');
  const o: Obj = {
    ...(known ? base : (raw as unknown as Obj)),
    id,
    type,
    name: str(raw.name, base.name, 120),
    parentId: typeof raw.parentId === 'string' ? raw.parentId : null,
    x: num(raw.x, 0),
    y: num(raw.y, 0),
    width: num(raw.width, 100, 0),
    height: num(raw.height, 100, 0),
    rotation: num(raw.rotation, 0, -3600, 3600),
    visible: raw.visible !== false,
    locked: raw.locked === true,
    opacity: num(raw.opacity, 1, 0, 1),
    fill: safeColor(raw.fill, base.fill),
    stroke: isObj(raw.stroke)
      ? {
          color: safeColor(raw.stroke.color, '#1c1d21') ?? '#1c1d21',
          width: num(raw.stroke.width, 1, 0, 500),
          dash: oneOf(raw.stroke.dash, ['solid', 'dashed', 'dotted'], 'solid'),
        }
      : null,
  };
  if (!known) return o;
  if (raw.radius !== undefined) o.radius = num(raw.radius, 0, 0);
  if (Array.isArray(raw.corners) && raw.corners.length === 4) o.corners = raw.corners.map((c: unknown) => num(c, 0, 0, 100000)) as Obj['corners'];
  if (raw.innerShadow === true) o.innerShadow = true;
  if (safeColor(raw.fill2, null)) o.fill2 = safeColor(raw.fill2, null)!;
  if (isObj(raw.stroke2))
    o.stroke2 = { color: safeColor(raw.stroke2.color, '#1c1d21') ?? '#1c1d21', width: num(raw.stroke2.width, 1, 0, 500), dash: oneOf(raw.stroke2.dash, ['solid', 'dashed', 'dotted'], 'solid') };
  if (o.stroke && isObj(raw.stroke) && (raw.stroke.cap === 'butt' || raw.stroke.cap === 'square')) o.stroke.cap = raw.stroke.cap;
  if (o.stroke && isObj(raw.stroke) && (raw.stroke.join === 'miter' || raw.stroke.join === 'bevel')) o.stroke.join = raw.stroke.join;
  if (o.stroke && isObj(raw.stroke) && (raw.stroke.align === 'inside' || raw.stroke.align === 'outside')) o.stroke.align = raw.stroke.align;
  if (isObj(raw.layers) && typeof raw.layers.flat === 'string' && Array.isArray(raw.layers.list))
    o.layers = {
      flat: str(raw.layers.flat, '', 80),
      list: raw.layers.list.slice(0, 50).filter(isObj).map((l: Raw) => ({
        name: str(l.name, 'Layer', 60), visible: l.visible !== false, opacity: num(l.opacity, 1, 0, 1),
        blend: oneOf(l.blend, [...LAYER_BLENDS], 'normal'),
        ...(isObj(l.style) ? { style: layerStyle(l.style) } : {}),
        ...(isObj(l.filters) ? { filters: cleanLook(l.filters) } : {}),
        ...(typeof l.folder === 'string' && l.folder ? { folder: str(l.folder, '', 40), folderOff: l.folderOff === true,
          ...(typeof l.folderOpacity === 'number' && l.folderOpacity >= 0 && l.folderOpacity < 1 ? { folderOpacity: l.folderOpacity } : {}),
          ...(LAYER_BLENDS.includes(l.folderBlend as never) ? { folderBlend: l.folderBlend as (typeof LAYER_BLENDS)[number] } : {}) } : {}),
        ...(typeof l.asset === 'string' ? { asset: str(l.asset, '', 80) } : {}),
        ...(typeof l.mask === 'string' ? { mask: str(l.mask, '', 80) } : {}),
        ...(isObj(l.adjust) ? { adjust: { brightness: num(l.adjust.brightness, 0, -100, 100), contrast: num(l.adjust.contrast, 0, -100, 100), saturation: num(l.adjust.saturation, 0, -100, 100), invert: l.adjust.invert === true, ...extraAdjust(l.adjust), ...curvePoints(l.adjust.curve) } } : {}),
      })).filter((l) => l.asset || l.adjust),
    };
  if (Array.isArray(raw.cuts)) {
    const cuts = raw.cuts.slice(0, 200).filter(isObj).filter((c: Raw) => Array.isArray(c.pts)).map((c: Raw) => ({
      pts: (c.pts as unknown[]).slice(0, 2000).filter(Array.isArray).map((p: unknown[]) => [num(p[0], 0, -1e5, 1e5), num(p[1], 0, -1e5, 1e5)] as [number, number]),
      ...(c.r !== undefined ? { r: num(c.r, 0.05, 0, 100) } : {}),
      ...(c.keep === true ? { keep: true } : {}),
    })).filter((c) => c.pts.length);
    if (cuts.length) o.cuts = cuts;
  }
  if (typeof raw.clipTo === 'string') o.clipTo = str(raw.clipTo, '', 80);
  if (raw.shadow === true) o.shadow = true;
  if (isObj(raw.shadowStyle))
    o.shadowStyle = { x: num(raw.shadowStyle.x, 0, -500, 500), y: num(raw.shadowStyle.y, 8, -500, 500), blur: num(raw.shadowStyle.blur, 24, 0, 500), color: safeColor(raw.shadowStyle.color, '#10121e38') ?? '#10121e38' };
  if (o.sides !== undefined) o.sides = Math.round(num(raw.sides, o.sides, 3, 64));
  if (Array.isArray(raw.points))
    o.points = raw.points.slice(0, 20000).filter(Array.isArray).map((p: unknown[]) =>
      [num(p[0], 0), num(p[1], 0), num(p[2], 0.5, 0, 1)]);
  if (raw.highlight === true) o.highlight = true;
  if (typeof raw.shape === 'string' && Object.hasOwn(SHAPE_DEFS, raw.shape)) o.shape = raw.shape;
  if (isObj(raw.gradient)) o.gradient = cleanGradient(raw.gradient);
  if (isObj(raw.pattern) && isPattern(raw.pattern.kind))
    o.pattern = { kind: raw.pattern.kind, color: safeColor(raw.pattern.color, '#1c1d21') ?? '#1c1d21', scale: num(raw.pattern.scale, 1, 0.25, 8) };
  if (raw.component === true) o.component = true;
  if (typeof raw.instanceOf === 'string') o.instanceOf = raw.instanceOf;
  if (typeof raw.sourceId === 'string') o.sourceId = raw.sourceId;
  if (Array.isArray(raw.overrides)) o.overrides = raw.overrides.filter((k): k is string => (OVERRIDABLE as readonly unknown[]).includes(k));
  if (typeof raw.brush === 'string') o.brush = oneOf<NonNullable<Obj['brush']>>(raw.brush, ['pen', 'brush', 'calligraphy', 'marker', 'taper', 'pencil', 'crayon', 'airbrush', 'neon', 'beads', 'shadow', 'outlined', 'glitter'], 'pen');
  if (type === 'connector') o.conn = cleanConn(raw.conn);
  if (type === 'vector') o.paths = cleanPaths(raw.paths);
  if (type === 'vector' && Array.isArray(raw.regions)) {
    const regions = raw.regions.slice(0, 200).flatMap((r: unknown) => {
      const v = (isObj(r) ? r : {}) as Raw;
      const at = Array.isArray(v.at) ? v.at.slice(0, 2) : [];
      const fill = safeColor(v.fill, null);
      return fill && typeof v.edges === 'string' && v.edges.length <= 4000 && at.length === 2 && at.every((n: unknown) => Number.isFinite(n)) ? [{ edges: v.edges, at: at as [number, number], fill }] : [];
    });
    if (regions.length) o.regions = regions;
  }
  if (type === 'text' || isObj(raw.text)) {
    const t: Raw = isObj(raw.text) ? raw.text : {};
    o.text = textStyle({
      content: str(t.content, '', 100000),
      font: str(t.font, textStyle().font, 80).replace(/[^\w \-]/g, ''),
      size: num(t.size, 20, 1, 1000),
      weight: num(t.weight, 400, 100, 900),
      italic: t.italic === true,
      underline: t.underline === true,
      align: oneOf<'left' | 'center' | 'right' | 'justify'>(t.align, ['left', 'center', 'right', 'justify'], 'left'),
      ...(t.valign === 'middle' || t.valign === 'bottom' ? { valign: t.valign as 'middle' | 'bottom' } : {}),
      ...(isObj(t.outline) && safeColor(t.outline.color, null) ? { outline: { color: safeColor(t.outline.color, null)!, width: num(t.outline.width, 1, 0, 50) } } : {}),
      ...(safeColor(t.glow, null) ? { glow: safeColor(t.glow, null)! } : {}),
      lineHeight: num(t.lineHeight, 1.3, 0.5, 5),
      letterSpacing: num(t.letterSpacing, 0, -20, 200),
      list: oneOf<'none' | 'bullet' | 'number'>(t.list, ['none', 'bullet', 'number'], 'none'),
      color: safeColor(t.color, null) ?? undefined,
      ...(typeof t.columns === 'number' ? { columns: num(t.columns, 1, 1, 4) } : {}),
      ...(t.wrapAround === true ? { wrapAround: true } : {}),
    });
    const family = (f: string) => f.replace(/[^\w \-]/g, '');
    const runs = (Array.isArray(t.runs) ? t.runs : []).slice(0, 2000).filter(isObj).map((r) => ({
      from: num(r.from, 0, 0, 100000), to: num(r.to, 0, 0, 100000),
      ...(typeof r.weight === 'number' ? { weight: num(r.weight, 400, 100, 900) } : {}),
      ...(typeof r.italic === 'boolean' ? { italic: r.italic } : {}),
      ...(typeof r.underline === 'boolean' ? { underline: r.underline } : {}),
      ...(safeColor(r.color, null) ? { color: safeColor(r.color, null)! } : {}),
      ...(safeColor(r.bg, null) ? { bg: safeColor(r.bg, null)! } : {}),
      ...(typeof r.link === 'string' && /^(https?:|mailto:)/i.test(r.link) ? { link: r.link.slice(0, 500) } : {}),
      ...(r.script === 'sup' || r.script === 'sub' ? { script: r.script as 'sup' | 'sub' } : {}),
      ...(typeof r.scale === 'number' ? { scale: num(r.scale, 1, 0.5, 3) } : {}),
      ...(typeof r.font === 'string' ? { font: family(str(r.font, '', 80)) } : {}),
    })).filter((r) => r.to > r.from);
    if (runs.length) o.text.runs = runs;
  }
  if (typeof raw.assetId === 'string') o.assetId = raw.assetId;
  if (raw.flipX === true) o.flipX = true;
  if (raw.flipY === true) o.flipY = true;
  if (typeof raw.blur === 'number') o.blur = num(raw.blur, 0, 0, 100);
  if ((BLENDS as readonly unknown[]).includes(raw.blend)) o.blend = raw.blend as Obj['blend'];
  if (raw.mask === true) o.mask = true;
  if (raw.rough === true) o.rough = true;
  if (TRANSITIONS.includes(raw.transition as never)) o.transition = raw.transition as Obj['transition'];
  if (ENTRANCES.includes(raw.anim as never)) o.anim = raw.anim as Obj['anim'];
  if (typeof raw.typeToken === 'string') o.typeToken = raw.typeToken.slice(0, 80);
  if (isObj(raw.pin)) {
    const PINS = ['start', 'end', 'both', 'center', 'scale'] as const;
    o.pin = { x: oneOf<Pin>(raw.pin.x, [...PINS], 'start'), y: oneOf<Pin>(raw.pin.y, [...PINS], 'start') };
  }
  if (isObj(raw.variant)) o.variant = { set: str(raw.variant.set, '', 80), name: str(raw.variant.name, '', 80) };
  const url = safeUrl(raw.url);
  if (url) o.url = url;
  if (raw.media === 'audio' || raw.media === 'video' || raw.media === 'file') o.media = raw.media;
  if (typeof raw.votes === 'number') o.votes = Math.round(num(raw.votes, 0, 0, 100000));
  if (type === 'rect' && isObj(raw.table) && Array.isArray(raw.table.cells)) {
    const rows = raw.table.cells.slice(0, MAX_ROWS).filter(Array.isArray) as unknown[][];
    const cols = Math.min(MAX_COLS, Math.max(1, ...rows.map((r) => r.length)));
    if (rows.length) o.table = { header: raw.table.header === true, cells: rows.map((r) => Array.from({ length: cols }, (_, i) => str(r[i], '', 2000))) };
  }
  if (typeof raw.fillToken === 'string') o.fillToken = raw.fillToken;
  if (typeof raw.notes === 'string') o.notes = raw.notes.slice(0, 4000);
  if (safeColor(raw.hoverFill, null)) o.hoverFill = safeColor(raw.hoverFill, null)!;
  if (typeof raw.link === 'string') o.link = raw.link;
  if (type === 'frame' && isObj(raw.grid))
    o.grid = { columns: Math.round(num(raw.grid.columns, 12, 1, 48)), gutter: num(raw.grid.gutter, 16, 0, 1000), margin: num(raw.grid.margin, 24, 0, 5000) };
  if (type === 'frame' && isObj(raw.layout)) {
    const l = raw.layout;
    o.layout = {
      direction: oneOf<'row' | 'column'>(l.direction, ['row', 'column'], 'column'),
      gap: num(l.gap, 8, -1000, 1000), padding: num(l.padding, 16, 0, 1000),
      align: oneOf<'start' | 'center' | 'end'>(l.align, ['start', 'center', 'end'], 'start'), hug: l.hug === true,
      ...(typeof l.gapToken === 'string' ? { gapToken: l.gapToken.slice(0, 80) } : {}),
      ...(typeof l.paddingToken === 'string' ? { paddingToken: l.paddingToken.slice(0, 80) } : {}),
    };
  }
  if (isObj(raw.adjust)) {
    const a = raw.adjust;
    o.adjust = Object.fromEntries(ADJUSTMENTS.filter(([k]) => typeof a[k] === 'number').map(([k, , neutral, lo, hi]) => [k, num(a[k], neutral, lo, hi)]));
  }
  if (isObj(raw.crop))
    o.crop = { x: num(raw.crop.x, 0, 0, 1), y: num(raw.crop.y, 0, 0, 1), w: num(raw.crop.w, 1, 0.01, 1), h: num(raw.crop.h, 1, 0.01, 1) };
  if (Array.isArray(raw.curve))
    o.curve = raw.curve.slice(0, 5000).filter(Array.isArray).map((p: unknown[]) => [num(p[0], 0), num(p[1], 0)]);
  if (o.children) o.children = Array.isArray(raw.children) ? raw.children.filter((c): c is string => typeof c === 'string') : [];
  if (isObj(raw.meta)) o.meta = raw.meta;
  return o;
}

function cleanPage(raw: Raw, index: number): Page {
  const src: Raw = isObj(raw.objects) ? raw.objects : {};
  const objects: Record<string, Obj> = {};
  for (const [id, v] of Object.entries(src)) if (isObj(v)) objects[id] = cleanObj(v, id);
  // Rebuild the tree so every object has exactly one parent and there are no cycles.
  const placed = new Set<string>();
  const claim = (ids: unknown, parentId: string | null): string[] =>
    (Array.isArray(ids) ? ids : []).filter((id): id is string => {
      if (typeof id !== 'string' || !objects[id] || placed.has(id)) return false;
      placed.add(id);
      objects[id].parentId = parentId;
      if (objects[id].children) objects[id].children = claim(objects[id].children, id);
      return true;
    });
  const order = claim(raw.order, null);
  const orphans = Object.keys(objects).filter((id) => !placed.has(id));
  return {
    id: str(raw.id, uid(), 80),
    name: str(raw.name, `Page ${index + 1}`, 120),
    background: safeColor(raw.background, null),
    ...(isPaper(raw.paper) ? { paper: raw.paper } : {}),
    ...(num(raw.hold, 1, 1, 48) > 1 ? { hold: Math.round(num(raw.hold, 1, 1, 48)) } : {}),
    objects,
    order: [...order, ...claim(orphans, null)],
    ...(Array.isArray(raw.guides) ? {
      guides: raw.guides.slice(0, 200).filter(isObj).map((g) => ({ axis: oneOf<'x' | 'y'>(g.axis, ['x', 'y'], 'x'), at: num(g.at, 0, -1e7, 1e7) })),
    } : {}),
    ...(Array.isArray(raw.comments) ? {
      comments: raw.comments.slice(0, 2000).filter(isObj).map((c) => ({
        id: str(c.id, uid(), 80), x: num(c.x, 0), y: num(c.y, 0), text: str(c.text, '', 4000), at: num(c.at, 0, 0, 1e14), done: c.done === true,
      })),
    } : {}),
  };
}

/** Parses untrusted project data into a valid document, migrating older schemas. */
export function validateDoc(raw: unknown): Doc {
  if (!isObj(raw) || !Array.isArray(raw.pages) || !raw.pages.length) throw new Error('This file is not a Dhurta Sketch project.');
  if (typeof raw.schema === 'number' && raw.schema > SCHEMA)
    throw new Error('This project was saved by a newer version of Dhurta Sketch. Update the app to open it.');
  const pages = raw.pages.filter(isObj).map(cleanPage);
  if (!pages.length) throw new Error('This project has no readable pages.');
  const assets: Record<string, AssetMeta> = {};
  for (const [id, a] of Object.entries(isObj(raw.assets) ? raw.assets : {})) {
    if (!isObj(a)) continue;
    assets[id] = {
      id, name: str(a.name, 'Image', 200), mime: str(a.mime, 'image/png', 60),
      width: num(a.width, 1, 1), height: num(a.height, 1, 1),
      credit: typeof a.credit === 'string' ? a.credit.slice(0, 200) : undefined,
      source: typeof a.source === 'string' ? a.source.slice(0, 200) : undefined,
    };
  }
  const now = Date.now();
  return {
    schema: SCHEMA,
    id: str(raw.id, uid(), 80),
    name: str(raw.name, 'Untitled', 200),
    createdAt: num(raw.createdAt, now, 0, 1e14),
    updatedAt: num(raw.updatedAt, now, 0, 1e14),
    pages,
    ...(Array.isArray(raw.textStyles) ? {
      textStyles: raw.textStyles.slice(0, 200).filter(isObj).map((t) => ({
        id: str(t.id, uid(), 80), name: str(t.name, 'Text style', 60), font: str(t.font, 'Instrument Sans Variable', 80).replace(/[^\w \-]/g, ''),
        size: num(t.size, 16, 1, 1000), weight: num(t.weight, 400, 100, 900), italic: t.italic === true,
        lineHeight: num(t.lineHeight, 1.35, 0.5, 4), letterSpacing: num(t.letterSpacing, 0, -20, 100),
      })),
    } : {}),
    ...(Array.isArray(raw.spaces) ? {
      spaces: raw.spaces.slice(0, 100).filter(isObj).map((t) => ({ id: str(t.id, uid(), 80), name: str(t.name, 'Spacing', 60), value: num(t.value, 8, 0, 1000) })),
    } : {}),
    ...(raw.mode === 'dark' ? { mode: 'dark' as const } : {}),
    ...(Array.isArray(raw.tokens) ? {
      tokens: raw.tokens.slice(0, 200).filter(isObj).map((t) => ({ id: str(t.id, uid(), 80), name: str(t.name, 'Colour', 60), color: safeColor(t.color, null) ?? '#000000', ...(safeColor(t.dark, null) ? { dark: safeColor(t.dark, null)! } : {}) })),
    } : {}),
    activePageId: pages.some((p) => p.id === raw.activePageId) ? (raw.activePageId as string) : pages[0].id,
    assets,
  };
}
