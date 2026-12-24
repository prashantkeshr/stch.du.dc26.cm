// Text to diagram, worked out locally: "A -> B: label" lines become a flowchart, an indented outline a mind map.
import * as cmd from '../store/commands';
import { createObj, textStyle } from './factory';
import { layered } from './layout';
import { layoutMind, mindLink, mindTopic } from './mind';
import type { Obj, Page, Point } from './types';

const ARROW = /\s*(?:->|→|=>)\s*/;
const MAX = 300;

export function diagramFromText(page: Page, source: string, at: Point): { page: Page; ids: string[] } | null {
  const lines = source.split('\n').filter((l) => l.trim()).slice(0, MAX);
  if (!lines.length) return null;
  let next = page;
  const ids: string[] = [];
  const add = (o: Obj) => { next = cmd.addObj(next, o); ids.push(o.id); return o.id; };

  if (!lines.some((l) => ARROW.test(l))) {
    // Outline: indentation gives the parent. Several top lines hang under the first.
    const stack: { indent: number; id: string }[] = [];
    let root = '';
    for (const line of lines) {
      const indent = line.match(/^\s*/)![0].replace(/\t/g, '    ').length;
      while (stack.length && stack[stack.length - 1].indent >= indent) stack.pop();
      const id = add(mindTopic(at.x, at.y, line.trim().replace(/^[-*•]\s+/, '')));
      const parent = stack.length ? stack[stack.length - 1].id : root;
      if (parent) add(mindLink(parent, id));
      else root = id;
      stack.push({ indent, id });
    }
    return { page: layoutMind(next, root), ids };
  }

  const named = new Map<string, string>();
  const node = (name: string) => {
    const known = named.get(name.toLowerCase());
    if (known) return known;
    const id = add(createObj('rect', {
      x: at.x, y: at.y, width: 160, height: 60, radius: 8,
      text: textStyle({ content: name, size: 14, align: 'center' }),
    }));
    named.set(name.toLowerCase(), id);
    return id;
  };
  const flow: string[] = [];
  for (const line of lines) {
    const parts = line.trim().split(ARROW);
    // A label follows the last step after a colon.
    const tail = /^(.*?)\s*:\s*(.+)$/.exec(parts[parts.length - 1]);
    if (parts.length > 1 && tail) parts[parts.length - 1] = tail[1];
    const names = parts.map((p) => p.trim()).filter(Boolean);
    const chain = names.map(node);
    flow.push(...chain);
    for (let i = 1; i < chain.length; i++)
      add(createObj('connector', {
        conn: { a: { id: chain[i - 1], side: 'auto', x: 0, y: 0 }, b: { id: chain[i], side: 'auto', x: 0, y: 0 }, route: 'elbow', startHead: 'none', endHead: 'arrow' },
        ...(tail && i === chain.length - 1 ? { text: textStyle({ content: tail[2], size: 13, align: 'center' }) } : {}),
      }));
  }
  return { page: layered(next, [...new Set(flow)], 'down'), ids };
}
