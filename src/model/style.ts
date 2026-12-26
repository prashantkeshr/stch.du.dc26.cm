// Copying the look of one object onto others.
import * as cmd from '../store/commands';
import { textHeight } from '../render/text';
import type { Obj, Page, TextStyle } from './types';

export type Style = Partial<Pick<Obj, 'fill' | 'stroke' | 'opacity' | 'radius' | 'shadow' | 'shadowStyle' | 'gradient'>> & { text?: Omit<TextStyle, 'content'> };

export function styleOf(o: Obj): Style {
  const { content: _c, ...text } = o.text ?? ({} as TextStyle);
  return {
    fill: o.fill, stroke: o.stroke, opacity: o.opacity, radius: o.radius, shadow: o.shadow, shadowStyle: o.shadowStyle, gradient: o.gradient,
    ...(o.text ? { text } : {}),
  };
}

const LINES = ['line', 'arrow', 'path', 'connector'];

export const pasteStyle = (page: Page, ids: string[], style: Style): Page =>
  cmd.patch(page, ids, (o) => {
    const change: Partial<Obj> = { opacity: style.opacity ?? o.opacity };
    if (style.stroke && (LINES.includes(o.type) || o.type !== 'text')) change.stroke = style.stroke;
    if (!LINES.includes(o.type) && o.type !== 'image' && o.type !== 'group') {
      Object.assign(change, { fill: style.fill ?? o.fill, gradient: style.gradient, radius: style.radius, shadow: style.shadow, shadowStyle: style.shadowStyle });
    }
    if (o.text && style.text) {
      const text = { ...style.text, content: o.text.content };
      change.text = text;
      // Only a text object is sized by its words; a shape keeps its size.
      if (o.type === 'text' && typeof document !== 'undefined') change.height = textHeight(text, o.width);
    }
    return change;
  });
