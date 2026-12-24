// Starting points. Presets set up frames on the one shared canvas; templates add editable objects.
import { createDoc, createObj, textStyle } from '../model/factory';
import type { Doc, Obj, TextStyle } from '../model/types';
import { addObj } from '../store/commands';
import { DIAGRAMS } from './diagrams';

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
  ...DIAGRAMS,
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
  {
    id: 'kanban', title: 'Kanban board', category: 'Planning',
    make: () => build('Kanban board', ['To do', 'Doing', 'Done'].flatMap((name, i) => {
      const f = { ...frame(name, i * 300, 0, 280, 520), fill: '#eef0f4' };
      return [f, [label(name, i * 300 + 20, 18, 240, { size: 20, weight: 700 }), f.id] as Add,
        ...[0, 1, 2].slice(0, 3 - i).map((k) => [box(i * 300 + 20, 70 + k * 100, 240, 84, { radius: 10, fill: '#ffffff', shadow: true, text: textStyle({ content: `Task ${k + 1}`, size: 15 }) }), f.id] as Add)];
    })),
  },
  {
    id: 'retro', title: 'Team retrospective', category: 'Planning',
    make: () => build('Retrospective', [['Went well', '#dcf5e6'], ['To improve', '#fde0d8'], ['Ideas', '#fdf0c2']].flatMap(([name, colour], i) => [
      label(name, i * 340, 0, 300, { size: 28, weight: 700 }),
      ...[0, 1, 2].map((k) => box(i * 340, 60 + k * 170, 160, 150, { fill: colour, shadow: true, text: textStyle({ content: 'Write here', size: 15, font: 'Caveat Variable' }) })),
    ])),
  },
  {
    id: 'week', title: 'Weekly planner', category: 'Planning',
    make: () => build('Weekly planner', ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'].flatMap((day, i) => [
      box(i * 220, 0, 210, 48, { fill: '#2f4fe0', radius: 8 }),
      label(day, i * 220, 13, 210, { size: 17, weight: 700, align: 'center' }, '#ffffff'),
      box(i * 220, 58, 210, 440, { fill: '#ffffff', radius: 8, stroke: { color: '#d4d6de', width: 1, dash: 'solid' } }),
    ])),
  },
  {
    id: 'swot', title: 'SWOT analysis', category: 'Business',
    make: () => build('SWOT analysis', [['Strengths', '#dcf5e6'], ['Weaknesses', '#fde0d8'], ['Opportunities', '#dfe4fb'], ['Threats', '#fdf0c2']].flatMap(([name, colour], i) => [
      box((i % 2) * 370, Math.floor(i / 2) * 270, 360, 260, { fill: colour, radius: 14 }),
      label(name, (i % 2) * 370 + 24, Math.floor(i / 2) * 270 + 22, 300, { size: 26, weight: 700 }),
      label('First point\nSecond point', (i % 2) * 370 + 24, Math.floor(i / 2) * 270 + 80, 310, { size: 17, lineHeight: 1.7, list: 'bullet' }),
    ])),
  },
  {
    id: 'roadmap', title: 'Project roadmap', category: 'Business',
    make: () => build('Project roadmap', [
      box(0, 100, 1000, 6, { fill: '#c9cede', radius: 3 }),
      ...['Research', 'Design', 'Build', 'Test', 'Launch'].flatMap((name, i) => [
        createObj('ellipse', { x: 40 + i * 220, y: 88, width: 30, height: 30, fill: '#2f4fe0', stroke: null }),
        label(name, i * 220, 138, 110, { size: 18, weight: 700, align: 'center' }),
        label(`Month ${i + 1}`, i * 220, 40, 110, { size: 14, align: 'center' }, '#5b5f70'),
      ]),
    ]),
  },
  {
    id: 'card', title: 'Business card', category: 'Graphic',
    make: () => {
      const a = frame('Front', 0, 0, 1050, 600), b = frame('Back', 1110, 0, 1050, 600);
      b.fill = '#1c2450';
      return build('Business card', [
        a, b,
        [box(70, 70, 120, 12, { fill: '#2f4fe0' }), a.id],
        [label('Your Name', 70, 330, 800, { size: 72, weight: 700, font: 'Source Serif 4 Variable' }), a.id],
        [label('Role\nname@example.com', 70, 440, 700, { size: 32, lineHeight: 1.5 }, '#5b5f70'), a.id],
        [label('Company', 1110, 250, 1050, { size: 90, weight: 800, align: 'center', font: 'Space Grotesk Variable' }, '#ffffff'), b.id],
      ]);
    },
  },
  {
    id: 'resume', title: 'One-page resume', category: 'Document',
    make: () => {
      const f = frame('Resume', 0, 0, 794, 1123);
      const inF = (o: Obj): Add => [o, f.id];
      const section = (name: string, y: number, body: string) => [
        inF(label(name, 64, y, 660, { size: 22, weight: 700 }, '#2f4fe0')),
        inF(box(64, y + 36, 666, 2, { fill: '#d4d6de' })),
        inF(label(body, 64, y + 52, 666, { size: 15, lineHeight: 1.6 })),
      ];
      return build('Resume', [
        f,
        inF(label('Your Name', 64, 60, 660, { size: 48, weight: 700, font: 'Source Serif 4 Variable' })),
        inF(label('Role you want · city · name@example.com', 64, 130, 660, { size: 16 }, '#5b5f70')),
        ...section('Profile', 190, 'Two or three lines about what you do well and what you are looking for.'),
        ...section('Experience', 320, 'Job title, Company (2023 to now)\nWhat you did and what changed because of it.\n\nJob title, Company (2020 to 2023)\nWhat you did and what changed because of it.'),
        ...section('Education', 580, 'Course, School (2016 to 2020)'),
        ...section('Skills', 700, 'Skill one, skill two, skill three'),
      ]);
    },
  },
  {
    id: 'story', title: 'Storyboard', category: 'Planning',
    make: () => build('Storyboard', [0, 1, 2, 3, 4, 5].flatMap((i) => [
      box((i % 3) * 340, Math.floor(i / 3) * 280, 320, 190, { fill: '#ffffff', stroke: { color: '#3a3d46', width: 2, dash: 'solid' }, rough: true }),
      label(`Scene ${i + 1}: what happens`, (i % 3) * 340, Math.floor(i / 3) * 280 + 202, 320, { size: 17, font: 'Caveat Variable' }),
    ])),
  },
];
