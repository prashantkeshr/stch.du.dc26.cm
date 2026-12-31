// Ready-made maps from Natural Earth (public domain). Nothing is fetched until a person asks.
const BASE = 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson/';

export type MapKind = 'countries' | 'states';
export const MAP_FILES: Record<MapKind, { title: string; url: string; bytes: number }> = {
  // The "ind" file draws borders the way India sees them.
  countries: { title: 'World countries', url: `${BASE}ne_10m_admin_0_countries_ind.geojson`, bytes: 13_242_091 },
  states: { title: 'States and provinces', url: `${BASE}ne_10m_admin_1_states_provinces.geojson`, bytes: 40_726_851 },
};
export const WORLD = 'The whole world';

/** The states file has no Indian version, so countries whose states would redraw India's borders are not offered. */
const WITHHELD = ['IND', 'PAK', 'CHN'];

interface Feature { properties: Record<string, string | null>; geometry: unknown }

// Reading the larger file takes a moment, so the last one read is kept.
let last: { source: string; list: Feature[] } | null = null;
function read(kind: MapKind, source: string): Feature[] {
  if (last?.source !== source) {
    let data: { features?: unknown };
    try { data = JSON.parse(source); } catch { throw new Error('The map did not download completely. Remove it and try again.'); }
    last = { source, list: (Array.isArray(data.features) ? data.features : []) as Feature[] };
  }
  return kind === 'states' ? last.list.filter((f) => !WITHHELD.includes(f.properties.adm0_a3 ?? '')) : last.list;
}

const sorted = (list: (string | null | undefined)[]) => [...new Set(list.filter((v): v is string => !!v))].sort((a, b) => a.localeCompare(b));

export function mapChoices(kind: MapKind, source: string): string[] {
  const list = read(kind, source);
  if (kind === 'states') return sorted(list.map((f) => f.properties.admin));
  return [WORLD, ...sorted(list.map((f) => f.properties.CONTINENT)), ...sorted(list.map((f) => f.properties.NAME))];
}

/** GeoJSON holding only the chosen places. */
export function cutMap(kind: MapKind, source: string, choice: string): string {
  const features = read(kind, source).filter((f) => (kind === 'states'
    ? f.properties.admin === choice
    : choice === WORLD || f.properties.CONTINENT === choice || f.properties.NAME === choice));
  if (!features.length) throw new Error(`No map of ${choice}.`);
  return JSON.stringify({ type: 'FeatureCollection', features });
}
