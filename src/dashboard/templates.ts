// Starting points. Presets set up frames on the one shared canvas; templates add editable objects.
import { createDoc, createObj, textStyle } from '../model/factory';
import type { Doc, Obj, TextStyle } from '../model/types';
import { addObj } from '../store/commands';
import { lineGeometry } from '../editor/interaction';

type Add = Obj | [Obj, string];
function build(name: string, items: Add[]): Doc {
  const doc = createDoc(name);
  let page = doc.pages[0];
  for (const item of items) {
    const [o, parent] = Array.isArray(item) ? item : [item, null];
    page = addObj(page, o, parent);
  }
  return { ...doc, pages: [page] };
}

const frame = (name: string, x: number, y: number, width: number, height: number) => createObj('frame', { name, x, y, width, height });
const box = (x: number, y: number, width: number, height: number, over: Partial<Obj> = {}) =>
  createObj('rect', { x, y, width, height, stroke: null, ...over });
const label = (content: string, x: number, y: number, width: number, t: Partial<TextStyle> = {}, fill = '#1c1d21') => {
  const style = textStyle({ content, ...t });
  return createObj('text', { x, y, width, height: Math.ceil(style.size * style.lineHeight * content.split('\n').length), text: style, fill });
};
const arrow = (ax: number, ay: number, bx: number, by: number) => createObj('arrow', lineGeometry({ x: ax, y: ay }, { x: bx, y: by }));

export interface Preset { id: string; title: string; note: string; category: string; w: number; h: number; make: () => Doc; tool?: 'pencil' }

export const PRESETS: Preset[] = [
  { id: 'canvas', title: 'Infinite canvas', note: 'No edges', category: 'Canvas', w: 0, h: 0, make: () => createDoc('Untitled canvas') },
  { id: 'sketch', title: 'Sketch', note: 'Pencil ready', category: 'Sketch', w: 4, h: 3, make: () => createDoc('Untitled sketch'), tool: 'pencil' },
  { id: 'square', title: 'Social post', note: '1080 × 1080', category: 'Graphic', w: 1, h: 1, make: () => build('Untitled post', [frame('Post', 0, 0, 1080, 1080)]) },
  { id: 'poster', title: 'Poster', note: 'A4, 794 × 1123', category: 'Graphic', w: 794, h: 1123, make: () => build('Untitled poster', [frame('Poster', 0, 0, 794, 1123)]) },
  { id: 'slides', title: 'Presentation', note: '1920 × 1080', category: 'Presentation', w: 16, h: 9, make: () => build('Untitled deck', [frame('Slide 1', 0, 0, 1920, 1080), frame('Slide 2', 2040, 0, 1920, 1080)]) },
  { id: 'phone', title: 'Phone screens', note: '390 × 844', category: 'UI', w: 390, h: 844, make: () => build('Untitled app', [frame('Screen 1', 0, 0, 390, 844), frame('Screen 2', 470, 0, 390, 844)]) },
  { id: 'desktop', title: 'Web page', note: '1440 × 1024', category: 'UI', w: 1440, h: 1024, make: () => build('Untitled page', [frame('Desktop', 0, 0, 1440, 1024)]) },
];

export interface Template { id: string; title: string; category: string; make: () => Doc }

export const TEMPLATES: Template[] = [
  {
    id: 'flow', title: 'Decision flow', category: 'Diagram',
    make: () => {
      const node = (x: number, y: number, over: Partial<Obj> = {}) => box(x, y, 180, 64, { radius: 8, stroke: { color: '#2f4fe0', width: 1.5, dash: 'solid' }, fill: '#eef1fd', ...over });
      const t = (s: string, x: number, y: number) => label(s, x, y, 180, { size: 15, weight: 500, align: 'center' });
      return build('Decision flow', [
        node(0, 0, { radius: 32 }), t('Request arrives', 0, 22),
        arrow(90, 64, 90, 128),
        createObj('polygon', { x: 0, y: 128, width: 180, height: 120, sides: 4, fill: '#fdf0c2', stroke: { color: '#e0a526', width: 1.5, dash: 'solid' } }), t('Is it valid?', 0, 178),
        arrow(180, 188, 300, 188), label('No', 222, 164, 40, { size: 13 }),
        node(300, 156), t('Reply with reason', 300, 178),
        arrow(90, 248, 90, 312), label('Yes', 100, 268, 40, { size: 13 }),
        node(0, 312, { radius: 32 }), t('Process it', 0, 334),
      ]);
    },
  },
  {
    id: 'wire', title: 'Mobile wireframe', category: 'UI',
    make: () => {
      const f = frame('Home', 0, 0, 390, 844);
      const grey = '#e8e8e5';
      const inF = (o: Obj): Add => [o, f.id];
      return build('Mobile wireframe', [
        f,
        inF(label('Today', 24, 56, 250, { size: 30, weight: 700 })),
        inF(createObj('ellipse', { x: 318, y: 54, width: 48, height: 48, fill: grey, stroke: null })),
        inF(box(24, 128, 342, 196, { radius: 14, fill: grey })),
        ...[0, 1, 2, 3].flatMap((i) => [
          inF(box(24, 352 + i * 88, 64, 64, { radius: 10, fill: grey })),
          inF(box(104, 362 + i * 88, 190, 14, { radius: 4, fill: '#cfcfca' })),
          inF(box(104, 388 + i * 88, 130, 10, { radius: 4, fill: grey })),
        ]),
        inF(box(24, 752, 342, 52, { radius: 26, fill: '#2f4fe0' })),
        inF(label('Add item', 24, 766, 342, { size: 16, weight: 600, align: 'center' }, '#ffffff')),
      ]);
    },
  },
  {
    id: 'event', title: 'Event poster', category: 'Graphic',
    make: () => {
      const f = frame('Poster', 0, 0, 794, 1123);
      f.fill = '#1c2450';
      const inF = (o: Obj): Add => [o, f.id];
      return build('Event poster', [
        f,
        inF(createObj('ellipse', { x: 400, y: 90, width: 520, height: 520, fill: '#2f4fe0', stroke: null })),
        inF(createObj('star', { x: 470, y: 420, width: 190, height: 190, sides: 8, fill: '#fdf0c2', stroke: null })),
        inF(label('Open\nstudio\nnight', 64, 560, 660, { size: 108, weight: 800, lineHeight: 1, font: 'Space Grotesk Variable' }, '#ffffff')),
        inF(label('Friday 14 March, 6 pm\nThe old print works', 64, 940, 600, { size: 30, lineHeight: 1.4 }, '#c7d0ff')),
      ]);
    },
  },
  {
    id: 'deck', title: 'Title and agenda slides', category: 'Presentation',
    make: () => {
      const a = frame('Title', 0, 0, 1920, 1080), b = frame('Agenda', 2040, 0, 1920, 1080);
      return build('Slide deck', [
        a, b,
        [box(0, 0, 40, 1080, { fill: '#2f4fe0' }), a.id],
        [label('Project name', 160, 400, 1500, { size: 140, weight: 700, font: 'Source Serif 4 Variable' }), a.id],
        [label('What we are building and why', 164, 600, 1500, { size: 48 }, '#5b5f70'), a.id],
        [label('Agenda', 2200, 160, 900, { size: 90, weight: 700, font: 'Source Serif 4 Variable' }), b.id],
        [label('Where we are\nWhat we learned\nWhat happens next', 2200, 380, 1400, { size: 56, lineHeight: 1.8, list: 'number' }), b.id],
      ]);
    },
  },
];
