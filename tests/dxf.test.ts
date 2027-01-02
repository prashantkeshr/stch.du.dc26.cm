import { describe, expect, it } from 'vitest';
import { dxfToSvg } from '../src/model/dxf';

const dxf = (...pairs: (string | number)[]) => ['0', 'SECTION', '2', 'ENTITIES', ...pairs.map(String), '0', 'ENDSEC', '0', 'EOF'].join('\r\n');

describe('drawings from a DXF file', () => {
  it('turns lines, circles and words into SVG the right way up, sized to fit', () => {
    const svg = dxfToSvg(dxf(0, 'LINE', 10, 0, 20, 0, 11, 100, 21, 50, 0, 'CIRCLE', 10, 50, 20, 25, 40, 10, 0, 'TEXT', 10, 0, 20, 50, 40, 5, 1, 'Plan <A>'));
    expect(svg).toContain('<line x1="0" y1="400" x2="800" y2="0"');
    expect(svg).toContain('<circle cx="400" cy="200" r="80"');
    expect(svg).toContain('>Plan &lt;A&gt;</text>');
  });
  it('closes a closed polyline and bends an arc', () => {
    const svg = dxfToSvg(dxf(0, 'LWPOLYLINE', 70, 1, 10, 0, 20, 0, 10, 80, 20, 0, 10, 80, 20, 80, 0, 'ARC', 10, 0, 20, 0, 40, 80, 50, 0, 51, 90));
    expect(svg).toContain('<polygon points="0,800 800,800 800,0"');
    expect(svg.match(/<polyline points="800,800 [^"]* 0,0"/)).toBeTruthy();
  });
  it('says so when there is nothing it can draw', () => {
    expect(() => dxfToSvg(dxf(0, 'HATCH'))).toThrow(/no lines/i);
    expect(() => dxfToSvg('AutoCAD Binary DXF\r\n')).toThrow(/text/i);
  });
});
