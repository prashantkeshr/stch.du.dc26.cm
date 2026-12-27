// Geographic maps from GeoJSON, drawn as ordinary shapes, with data colouring, pins and a scale bar.
import { createObj, textStyle } from './factory';
import { simplify } from './geometry';
import { fromWorld } from './path';
import type { Obj, Point } from './types';

const R = 6378137, MAX_FEATURES = 1500, MAX_POINTS = 60_000;
type Position = [number, number];
interface Feature { properties?: Record<string, unknown> | null; geometry?: { type: string; coordinates?: unknown } | null }

const isPosition = (p: unknown): p is Position => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1]);
const ring = (v: unknown): Position[] => (Array.isArray(v) ? v.filter(isPosition).map((p) => [p[0], p[1]] as Position) : []);
const rings = (v: unknown) => (Array.isArray(v) ? v.map(ring).filter((r) => r.length > 1) : []);
/** Web Mercator, in metres, with north upward on screen. */
const project = ([lon, lat]: Position): [number, number] => {
  const clamped = Math.max(-85, Math.min(85, lat));
  return [(R * lon * Math.PI) / 180, -R * Math.log(Math.tan(Math.PI / 4 + (clamped * Math.PI) / 360))];
};

function features(source: string): Feature[] {
  if (source.length > 25_000_000) throw new Error('That map file is too big. Simplify it first.');
  let data: { type?: string; features?: unknown; geometry?: unknown };
  try { data = JSON.parse(source); } catch { throw new Error('That file is not GeoJSON.'); }
  const list = data?.type === 'FeatureCollection' && Array.isArray(data.features) ? data.features
    : data?.type === 'Feature' ? [data] : data?.type ? [{ geometry: data }] : [];
  if (!list.length) throw new Error('No places found in that file.');
  return (list as Feature[]).filter((f) => f?.geometry?.type).slice(0, MAX_FEATURES);
}

interface Part { name: string; kind: 'area' | 'line' | 'point'; rings: [number, number][][] }

export function geoObjects(source: string, at: Point, width = 800): Obj[] {
  const parts: Part[] = features(source).flatMap((f, i): Part[] => {
    const g = f.geometry!, c = g.coordinates;
    const p = f.properties ?? {};
    const name = String(p.name ?? p.NAME ?? p.st_nm ?? p.ST_NM ?? p.district ?? p.admin ?? `Place ${i + 1}`).slice(0, 80);
    const made = (kind: Part['kind'], list: Position[][]): Part[] => (list.length ? [{ name, kind, rings: list.map((r) => r.map(project)) }] : []);
    if (g.type === 'Polygon') return made('area', rings(c));
    if (g.type === 'MultiPolygon') return made('area', Array.isArray(c) ? c.flatMap(rings) : []);
    if (g.type === 'LineString') return made('line', [ring(c)].filter((r) => r.length > 1));
    if (g.type === 'MultiLineString') return made('line', rings(c));
    if (g.type === 'Point') return made('point', isPosition(c) ? [[c]] : []);
    return [];
  });
  const all = parts.flatMap((p) => p.rings.flat());
  if (!all.length) throw new Error('No places found in that file.');
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of all) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const k = width / Math.max(x1 - x0, y1 - y0, 1);
  // Ground metres per unit on the board, at the middle of the map.
  const midLat = Math.atan(Math.sinh(-(y0 + y1) / 2 / R));
  const mpp = Math.cos(midLat) / k;
  const place = ([x, y]: [number, number]): [number, number] => [at.x + (x - x0) * k, at.y + (y - y0) * k];
  // Detail finer than can be seen is dropped, more so for very detailed files.
  const fine = Math.max(0.5, all.length / MAX_POINTS);
  return parts.map((part) => {
    const meta = { region: part.name, mpp };
    if (part.kind === 'point') {
      const [x, y] = place(part.rings[0][0]);
      return createObj('ellipse', { name: part.name, x: x - 4, y: y - 4, width: 8, height: 8, fill: '#c0164a', stroke: null, meta });
    }
    const paths = part.rings.map((r) => r.map(place)).map((r) => (r.length > 8 ? (simplify(r, fine) as [number, number][]) : r))
      .filter((r) => r.length > 1).map((r) => ({ closed: part.kind === 'area', nodes: r.map(([x, y]) => ({ p: { x, y } })) }));
    return createObj('vector', {
      name: part.name, meta, ...fromWorld(paths.length ? paths : [{ closed: false, nodes: [{ p: at }, { p: at }] }]),
      fill: part.kind === 'area' ? '#dfe4e1' : null, stroke: { color: part.kind === 'area' ? '#5c6360' : '#2f6fed', width: part.kind === 'area' ? 0.8 : 1.5, dash: 'solid' },
    });
  });
}

/** "name, number" lines; a heading line is skipped. */
export function readTable(text: string): [string, number][] {
  return text.split('\n').slice(0, 2000).flatMap((line): [string, number][] => {
    const m = /^\s*(.+?)\s*[,;\t]\s*(-?[\d.]+)\s*$/.exec(line);
    return m && Number.isFinite(Number(m[2])) ? [[m[1].replace(/^"|"$/g, ''), Number(m[2])]] : [];
  });
}

const STEPS = 5;
function shade(color: string, t: number) {
  const mix = 0.15 + 0.85 * t;
  return `#${[1, 3, 5].map((i) => Math.round(255 + (parseInt(color.slice(i, i + 2), 16) - 255) * mix).toString(16).padStart(2, '0')).join('')}`;
}

/** Five shades from the lowest value to the highest, and a key that says which is which. */
export function shadeRegions(objects: Obj[], table: [string, number][], color: string) {
  const values = new Map(table.map(([n, v]) => [n.toLowerCase(), v]));
  const hit = objects.filter((o) => typeof o.meta?.region === 'string' && values.has((o.meta.region as string).toLowerCase()));
  if (!hit.length) throw new Error('None of those names are on the map.');
  const found = new Set(hit.map((o) => (o.meta!.region as string).toLowerCase()));
  const numbers = hit.map((o) => values.get((o.meta!.region as string).toLowerCase())!);
  const low = Math.min(...numbers), span = Math.max(...numbers) - low || 1;
  const band = (v: number) => Math.min(STEPS - 1, Math.floor(((v - low) / span) * STEPS));
  const fills = new Map(hit.map((o) => [o.id, shade(color, band(values.get((o.meta!.region as string).toLowerCase())!) / (STEPS - 1))]));
  const right = Math.max(...objects.map((o) => o.x + o.width)) + 24, top = Math.min(...objects.map((o) => o.y));
  const round = (v: number) => +v.toPrecision(3);
  const legend = Array.from({ length: STEPS }, (_, i) => [
    createObj('rect', { name: 'Key', x: right, y: top + i * 26, width: 18, height: 18, fill: shade(color, i / (STEPS - 1)), stroke: null }),
    createObj('text', { name: 'Key label', x: right + 26, y: top + i * 26, width: 120, height: 18, text: textStyle({ content: `${round(low + (span / STEPS) * i)} to ${round(low + (span / STEPS) * (i + 1))}`, size: 12 }) }),
  ]).flat();
  return { fills, legend, missed: table.filter(([n]) => !found.has(n.toLowerCase())).map(([n]) => n) };
}

/** A map pin whose tip is at the point, with its name beside it. */
export function pinObjects(name: string, at: Point): Obj[] {
  const r = 10, cy = at.y - 24;
  const nodes = [
    { p: { x: at.x, y: at.y } },
    { p: { x: at.x - r, y: cy }, out: { x: at.x - r, y: cy - r * 1.33 } },
    { p: { x: at.x + r, y: cy }, in: { x: at.x + r, y: cy - r * 1.33 } },
  ];
  return [
    createObj('vector', { name: name || 'Pin', fill: '#c0164a', stroke: { color: '#ffffff', width: 1.5, dash: 'solid' }, ...fromWorld([{ closed: true, nodes }]) }),
    createObj('text', { name: 'Pin name', x: at.x + 14, y: cy - 10, width: Math.max(40, name.length * 8), height: 20, text: textStyle({ content: name, size: 14 }) }),
  ];
}

/** A bar standing for a round distance, about 150 units long at most. */
export function scaleBar(metresPerUnit: number, at: Point): Obj[] {
  const room = metresPerUnit * 200;
  const power = 10 ** Math.floor(Math.log10(room));
  const metres = [5, 2, 1].map((n) => n * power).find((v) => v <= room)!;
  const width = metres / metresPerUnit;
  return [
    createObj('rect', { name: 'Scale bar', x: at.x, y: at.y, width, height: 6, fill: '#1c1d21', stroke: null }),
    createObj('text', { name: 'Scale', x: at.x, y: at.y + 10, width: Math.max(60, width), height: 18, text: textStyle({ content: metres >= 1000 ? `${metres / 1000} km` : `${metres} m`, size: 12 }) }),
  ];
}
