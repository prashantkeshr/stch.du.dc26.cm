import { describe, expect, it } from 'vitest';
import { geoObjects } from '../src/model/geo';
import { cutMap, mapChoices } from '../src/model/mapData';

const square = (x: number) => ({ type: 'Polygon', coordinates: [[[x, 0], [x + 1, 0], [x + 1, 1], [x, 1], [x, 0]]] });
const countries = JSON.stringify({ type: 'FeatureCollection', features: [
  { properties: { NAME: 'India', CONTINENT: 'Asia', ADM0_A3: 'IND' }, geometry: square(0) },
  { properties: { NAME: 'Nepal', CONTINENT: 'Asia', ADM0_A3: 'NPL' }, geometry: square(2) },
  { properties: { NAME: 'France', CONTINENT: 'Europe', ADM0_A3: 'FRA' }, geometry: square(4) },
] });
const states = JSON.stringify({ type: 'FeatureCollection', features: ['France', 'India', 'China', 'Pakistan', 'Nepal'].map((admin, i) => ({
  properties: { name: `${admin} part`, admin, adm0_a3: { France: 'FRA', India: 'IND', China: 'CHN', Pakistan: 'PAK', Nepal: 'NPL' }[admin] }, geometry: square(i * 2),
})) });
const names = (source: string) => geoObjects(source, { x: 0, y: 0 }).map((o) => o.name);

describe('maps fetched when asked for', () => {
  it('offers the world, each continent and each country', () => {
    expect(mapChoices('countries', countries)).toEqual(['The whole world', 'Asia', 'Europe', 'France', 'India', 'Nepal']);
  });
  it('cuts out just what was chosen', () => {
    expect(names(cutMap('countries', countries, 'The whole world'))).toEqual(['India', 'Nepal', 'France']);
    expect(names(cutMap('countries', countries, 'Asia'))).toEqual(['India', 'Nepal']);
    expect(names(cutMap('countries', countries, 'France'))).toEqual(['France']);
    expect(() => cutMap('countries', countries, 'Atlantis')).toThrow(/No map/);
  });
  it('leaves out states where the source does not show India’s borders', () => {
    expect(mapChoices('states', states)).toEqual(['France', 'Nepal']);
    expect(names(cutMap('states', states, 'Nepal'))).toEqual(['Nepal part']);
    expect(() => cutMap('states', states, 'China')).toThrow(/No map/);
  });
});
