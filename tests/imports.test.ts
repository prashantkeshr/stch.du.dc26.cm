import { describe, expect, it } from 'vitest';
import { pathData, svgShapes, type El } from '../src/export/svgImport';
import { fromExcalidraw } from '../src/export/excalidraw';

const el = (tag: string, attrs: Record<string, string> = {}, children: El[] = [], text = ''): El => ({ tag, attrs, children, text });
const at = (o: { x: number; y: number; width: number; height: number }) => [o.x, o.y, o.width, o.height].map((v) => Math.round(v));

describe('SVG as editable shapes', () => {
  it('reads path commands as curves, including arcs', () => {
    const [p] = pathData('M10 10 h20 v20 H10 z');
    expect([p.closed, p.nodes.map((n) => n.p)]).toEqual([true, [[10, 10], [30, 10], [30, 30], [10, 30]]]);
    const [arc] = pathData('M0 0 A10 10 0 0 1 20 0');
    expect(arc.nodes.length).toBe(3);
    expect(arc.nodes[1].p.map((v) => Math.round(v))).toEqual([10, -10]);
    expect(pathData('M0 0 q5 10 10 0 t10 0')[0].nodes.length).toBe(3);
  });
  it('keeps plain shapes plain, with inherited style and transforms', () => {
    const objs = svgShapes(el('svg', {}, [el('g', { transform: 'translate(100 50) scale(2)', fill: '#ff0000', style: 'stroke:#00ff00;stroke-width:3' }, [
      el('rect', { x: '0', y: '0', width: '10', height: '20' }),
      el('circle', { cx: '30', cy: '10', r: '5' }),
      el('text', { x: '0', y: '40', 'font-size': '10' }, [], 'Hi'),
    ])]));
    expect(objs.map((o) => o.type)).toEqual(['rect', 'ellipse', 'text']);
    expect(at(objs[0])).toEqual([100, 50, 20, 40]);
    expect(at(objs[1])).toEqual([150, 60, 20, 20]);
    expect([objs[0].fill, objs[0].stroke!.color, objs[0].stroke!.width, objs[2].text!.size]).toEqual(['#ff0000', '#00ff00', 6, 20]);
  });
  it('turns everything else into editable paths and ignores what is hidden', () => {
    const objs = svgShapes(el('svg', {}, [
      el('defs', {}, [el('rect', { width: '5', height: '5' })]),
      el('rect', { width: '10', height: '10', transform: 'rotate(45)' }),
      el('polygon', { points: '0,0 10,0 5,8', fill: 'none' }),
      el('path', { d: 'M0 0L10 10', display: 'none' }),
    ]));
    expect(objs.map((o) => [o.type, o.fill])).toEqual([['vector', '#000000'], ['vector', null]]);
    expect(objs[1].paths![0].nodes.map((n) => [n.u, n.v])).toEqual([[0, 0], [1, 0], [0.5, 1]]);
  });
});

describe('Excalidraw files', () => {
  it('reads shapes, arrows and words, and lays library items side by side', () => {
    const shape = { type: 'rectangle', x: 0, y: 0, width: 50, height: 40, strokeColor: '#1e1e1e', backgroundColor: 'transparent', roughness: 1 };
    const page = fromExcalidraw(JSON.stringify({ type: 'excalidrawlib', libraryItems: [
      { elements: [shape, { type: 'text', x: 5, y: 5, width: 40, height: 20, text: 'A', fontSize: 16 }] },
      { elements: [{ ...shape, type: 'diamond' }, { type: 'arrow', x: 0, y: 0, points: [[0, 0], [30, 20]] }] },
    ] }));
    const all = page.order.map((i) => page.objects[i]);
    expect(all.map((o) => o.type)).toEqual(['group', 'group']);
    expect(all[1].x).toBeGreaterThan(all[0].x + all[0].width);
    const parts = Object.values(page.objects).filter((o) => o.type !== 'group');
    expect(parts.map((o) => o.type).sort()).toEqual(['arrow', 'polygon', 'rect', 'text']);
    expect(parts.find((o) => o.type === 'rect')!.rough).toBe(true);
  });
  it('rejects other files', () => expect(() => fromExcalidraw('{"a":1}')).toThrow(/Excalidraw/));
});

describe('SVG colour names', () => {
  it('are understood', () => {
    const [o] = svgShapes(el('svg', {}, [el('rect', { width: '5', height: '5', fill: 'Red', stroke: 'white' })]));
    expect([o.fill, o.stroke!.color]).toEqual(['#ff0000', '#ffffff']);
  });
});
