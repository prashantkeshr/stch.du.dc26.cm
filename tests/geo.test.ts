import { describe, expect, it } from 'vitest';
import { geoObjects, pinObjects, readTable, scaleBar, shadeRegions } from '../src/model/geo';

const square = (name: string, w: number, s: number) => ({ type: 'Feature', properties: { name }, geometry: { type: 'Polygon', coordinates: [[[w, s], [w + 1, s], [w + 1, s + 1], [w, s + 1], [w, s]]] } });
const map = JSON.stringify({ type: 'FeatureCollection', features: [square('West', 0, 0), square('East', 1, 0), { type: 'Feature', properties: { name: 'Town' }, geometry: { type: 'Point', coordinates: [0.5, 0.5] } }] });

describe('maps from GeoJSON', () => {
  const made = geoObjects(map, { x: 0, y: 0 }, 800);
  it('draws each place as a named shape, north up, to the width asked', () => {
    expect(made.map((o) => [o.name, o.type])).toEqual([['West', 'vector'], ['East', 'vector'], ['Town', 'ellipse']]);
    expect(Math.round(made[0].width + made[1].width)).toBe(800);
    expect(made[1].x).toBeGreaterThan(made[0].x);
    expect(made[0].meta!.region).toBe('West');
  });
  it('rejects what is not a map', () => {
    expect(() => geoObjects('nope', { x: 0, y: 0 })).toThrow();
    expect(() => geoObjects('{"type":"FeatureCollection","features":[]}', { x: 0, y: 0 })).toThrow();
  });
  it('colours places from a table and makes a key', () => {
    const table = readTable('Place, people\nwest, 10\nEast; 90\nNowhere, 5');
    expect(table).toEqual([['west', 10], ['East', 90], ['Nowhere', 5]]);
    const out = shadeRegions(made, table, '#c0164a');
    expect(out.fills.size).toBe(2);
    expect(out.fills.get(made[0].id)).not.toBe(out.fills.get(made[1].id));
    expect(out.legend.filter((o) => o.type === 'rect').length).toBeGreaterThan(1);
    expect(out.missed).toEqual(['Nowhere']);
  });
  it('puts a labelled pin, and a bar of a round distance', () => {
    expect(pinObjects('Home', { x: 5, y: 40 }).map((o) => o.type)).toEqual(['vector', 'text']);
    const [bar, label] = scaleBar(made[0].meta!.mpp as number, { x: 0, y: 0 });
    expect(label.text!.content).toMatch(/^(1|2|5)0* (m|km)$/);
    expect(bar.width).toBeGreaterThan(40);
    expect(bar.width).toBeLessThan(260);
  });
});
