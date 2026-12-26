// Ready-made vector stickers: ordinary shapes with words, so they stay editable.
import { createObj, textStyle } from './factory';
import type { Obj, ObjType } from './types';

export interface Sticker { id: string; label: string; type: ObjType; fill: string; ink: string; w: number; h: number; radius?: number; sides?: number }

export const STICKERS: Sticker[] = [
  { id: 'todo', label: 'To do', type: 'rect', fill: '#fdf0c2', ink: '#5c4400', w: 120, h: 40, radius: 20 },
  { id: 'doing', label: 'In progress', type: 'rect', fill: '#dfe4fb', ink: '#1d2a75', w: 140, h: 40, radius: 20 },
  { id: 'done', label: 'Done', type: 'rect', fill: '#d6f2e4', ink: '#0d5c3c', w: 110, h: 40, radius: 20 },
  { id: 'blocked', label: 'Blocked', type: 'rect', fill: '#fbdcdc', ink: '#8a1c1c', w: 120, h: 40, radius: 20 },
  { id: 'idea', label: 'Idea', type: 'ellipse', fill: '#ffd84d', ink: '#3f3000', w: 90, h: 90 },
  { id: 'question', label: '?', type: 'ellipse', fill: '#8b5cf6', ink: '#ffffff', w: 64, h: 64 },
  { id: 'important', label: '!', type: 'polygon', fill: '#d64545', ink: '#ffffff', w: 80, h: 72, sides: 3 },
  { id: 'urgent', label: 'Urgent', type: 'rect', fill: '#d64545', ink: '#ffffff', w: 110, h: 40, radius: 6 },
  { id: 'approved', label: 'Approved', type: 'rect', fill: '#1f9d68', ink: '#ffffff', w: 130, h: 40, radius: 6 },
  { id: 'draft', label: 'Draft', type: 'rect', fill: '#e4e6ee', ink: '#3b3f4d', w: 100, h: 40, radius: 6 },
  { id: 'yes', label: 'Yes', type: 'ellipse', fill: '#d6f2e4', ink: '#0d5c3c', w: 70, h: 70 },
  { id: 'no', label: 'No', type: 'ellipse', fill: '#fbdcdc', ink: '#8a1c1c', w: 70, h: 70 },
  { id: 'plus-one', label: '+1', type: 'ellipse', fill: '#1ea7e0', ink: '#ffffff', w: 60, h: 60 },
  { id: 'wow', label: 'Wow', type: 'star', fill: '#ffd84d', ink: '#3f3000', w: 110, h: 110, sides: 12 },
  { id: 'new', label: 'New', type: 'star', fill: '#e0a526', ink: '#2b1d00', w: 100, h: 100, sides: 10 },
];

export function stickerObject(s: Sticker, x: number, y: number): Obj {
  return createObj(s.type, {
    name: `${s.label} sticker`, x: x - s.w / 2, y: y - s.h / 2, width: s.w, height: s.h, fill: s.fill, stroke: null, shadow: true,
    radius: s.radius, ...(s.sides ? { sides: s.sides } : {}),
    text: textStyle({ content: s.label, size: s.label.length < 2 ? 28 : 15, weight: 700, align: 'center', color: s.ink }),
  });
}
