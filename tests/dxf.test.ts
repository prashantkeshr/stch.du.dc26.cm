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
    expect(() => dxfToSvg(dxf(0, '3DSOLID'))).toThrow(/no lines/i);
    expect(() => dxfToSvg('AutoCAD Binary DXF\r\n')).toThrow(/text/i);
  });
});

const file = (sections: Record<string, (string | number)[]>) => [...Object.entries(sections).flatMap(([name, pairs]) => ['0', 'SECTION', '2', name, ...pairs.map(String), '0', 'ENDSEC']), '0', 'EOF'].join('\n');

describe('blocks, dimensions and hatching', () => {
  it('places a block where it is inserted, scaled and turned', () => {
    const svg = dxfToSvg(file({
      BLOCKS: [0, 'BLOCK', 2, 'ARM', 10, 0, 20, 0, 0, 'LINE', 10, 0, 20, 0, 11, 10, 21, 0, 0, 'ENDBLK'],
      ENTITIES: [0, 'LINE', 10, 0, 20, 0, 11, 100, 21, 0, 0, 'INSERT', 2, 'ARM', 10, 50, 20, 0, 41, 2, 42, 2, 50, 90],
    }));
    // from (50, 0), twenty long and pointing up, in a drawing 100 × 20 shown eight times the size
    expect(svg).toContain('<line x1="400" y1="160" x2="400" y2="0"');
  });
  it('does not loop on a block that holds itself', () => {
    const svg = dxfToSvg(file({
      BLOCKS: [0, 'BLOCK', 2, 'A', 10, 0, 20, 0, 0, 'LINE', 10, 0, 20, 0, 11, 10, 21, 10, 0, 'INSERT', 2, 'A', 10, 1, 20, 1, 0, 'ENDBLK'],
      ENTITIES: [0, 'INSERT', 2, 'A', 10, 0, 20, 0],
    }));
    expect(svg.match(/<line /g)!.length).toBeLessThanOrEqual(12);
  });
  it('draws a dimension from the picture the file keeps of it', () => {
    const svg = dxfToSvg(file({
      BLOCKS: [0, 'BLOCK', 2, '*D1', 10, 0, 20, 0, 0, 'LINE', 10, 0, 20, 5, 11, 40, 21, 5, 0, 'MTEXT', 10, 20, 20, 6, 40, 2, 1, '40', 0, 'ENDBLK'],
      ENTITIES: [0, 'DIMENSION', 2, '*D1', 10, 40, 20, 5],
    }));
    expect(svg).toContain('<line ');
    expect(svg).toContain('>40</text>');
  });
  it('fills hatched areas from their edges', () => {
    const svg = dxfToSvg(file({ ENTITIES: [0, 'HATCH', 2, 'SOLID', 70, 1, 91, 1, 92, 2, 72, 0, 73, 1, 93, 3, 10, 0, 20, 0, 10, 80, 20, 0, 10, 80, 20, 80, 97, 0, 75, 0, 76, 1] }));
    expect(svg).toContain('<polygon points="0,800 800,800 800,0" fill="#c9cbd3"');
    const edges = dxfToSvg(file({ ENTITIES: [0, 'HATCH', 2, 'ANSI31', 91, 1, 92, 1, 93, 3, 72, 1, 10, 0, 20, 0, 11, 80, 21, 0, 72, 1, 10, 80, 20, 0, 11, 80, 21, 80, 72, 1, 10, 80, 20, 80, 11, 0, 21, 0, 97, 0, 75, 0, 76, 1] }));
    expect(edges).toContain('<polygon points="0,800 800,800 800,800 800,0 800,0 0,800"');
  });
});
