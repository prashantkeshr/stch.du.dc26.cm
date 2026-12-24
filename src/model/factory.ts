import { SCHEMA, type Doc, type Obj, type ObjType, type Page, type TextStyle } from './types';

export const uid = () =>
  Date.now().toString(36) + Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => (b % 36).toString(36)).join('');

export const FONTS = [
  'Instrument Sans Variable',
  'Source Serif 4 Variable',
  'Space Grotesk Variable',
  'JetBrains Mono Variable',
  'Caveat Variable',
  'Arial',
  'Georgia',
  'Times New Roman',
  'Courier New',
];

export const textStyle = (over: Partial<TextStyle> = {}): TextStyle => ({
  content: '',
  font: FONTS[0],
  size: 20,
  weight: 400,
  italic: false,
  underline: false,
  align: 'left',
  lineHeight: 1.3,
  letterSpacing: 0,
  list: 'none',
  ...over,
});

const NAMES: Record<ObjType, string> = {
  rect: 'Rectangle', ellipse: 'Ellipse', polygon: 'Polygon', star: 'Star', line: 'Line', arrow: 'Arrow',
  path: 'Stroke', text: 'Text', image: 'Image', frame: 'Frame', group: 'Group', connector: 'Connector', vector: 'Path',
};

export function createObj(type: ObjType, over: Partial<Obj> = {}): Obj {
  const linear = type === 'line' || type === 'arrow' || type === 'path' || type === 'connector';
  const o: Obj = {
    id: uid(),
    type,
    name: NAMES[type],
    parentId: null,
    x: 0,
    y: 0,
    width: 100,
    height: 100,
    rotation: 0,
    visible: true,
    locked: false,
    opacity: 1,
    fill: linear || type === 'group' || type === 'image' ? null : type === 'text' ? '#1c1d21' : type === 'frame' ? '#ffffff' : '#dfe4fb',
    stroke: linear ? { color: '#1c1d21', width: 2, dash: 'solid' }
      : type === 'rect' || type === 'ellipse' || type === 'polygon' || type === 'star' || type === 'vector'
        ? { color: '#2f4fe0', width: 1.5, dash: 'solid' } : null,
  };
  if (type === 'polygon') o.sides = 3;
  if (type === 'star') o.sides = 5;
  if (type === 'line' || type === 'arrow') o.points = [[0, 0], [1, 1]];
  if (type === 'text') o.text = textStyle();
  if (type === 'vector') o.paths = [];
  if (type === 'connector')
    o.conn = { a: { x: 0, y: 0 }, b: { x: 100, y: 100 }, route: 'elbow', startHead: 'none', endHead: 'arrow' };
  if (type === 'group' || type === 'frame') o.children = [];
  return { ...o, ...over };
}

export const createPage = (name = 'Page 1'): Page => ({ id: uid(), name, background: null, objects: {}, order: [] });

export function createDoc(name = 'Untitled'): Doc {
  const page = createPage();
  const now = Date.now();
  return { schema: SCHEMA, id: uid(), name, createdAt: now, updatedAt: now, pages: [page], activePageId: page.id, assets: {} };
}
