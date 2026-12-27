// Diagrams written as text: Mermaid flowcharts and sequences, Graphviz DOT and PlantUML sequences.
// A useful part of each language, read here; nothing is sent to a diagram server.
import * as cmd from '../store/commands';
import { createDoc, createObj, textStyle } from './factory';
import { diagramFromText } from './fromText';
import { layered } from './layout';
import type { Obj, ObjType, Page, Point } from './types';

const MAX = 200;
interface Node { id: string; label: string; type: ObjType; over?: Partial<Obj> }
interface Edge { a: string; b: string; label?: string; dashed?: boolean; head?: boolean }

const clean = (s: string) => s.trim().replace(/^"(.*)"$/, '$1').replace(/<br\s*\/?>|\\n/gi, '\n').slice(0, 200);
const center = (content: string, size = 14) => textStyle({ content, size, align: 'center' });

function sequence(lines: string[], at: Point): Obj[] {
  const people: { id: string; label: string }[] = [], messages: { a: string; b: string; label: string; dashed: boolean }[] = [];
  const person = (id: string, label = id) => {
    if (!people.some((p) => p.id === id)) people.push({ id, label: clean(label) });
  };
  for (const line of lines) {
    const named = /^(?:participant|actor)\s+("[^"]+"|\S+)(?:\s+as\s+(.+))?$/i.exec(line);
    // Mermaid writes "participant A as Alice"; PlantUML writes participant "Alice" as A.
    if (named) {
      const quoted = named[1].startsWith('"') && !!named[2];
      person(clean(quoted ? named[2] : named[1]), clean(quoted ? named[1] : named[2] ?? named[1]));
      continue;
    }
    const m = /^([^\s:<>-]+)\s*(-{1,2}>{1,2}|-{1,2}x|<-{1,2})\s*([^\s:]+)\s*(?::\s*(.*))?$/.exec(line);
    if (!m) continue;
    const back = m[2].startsWith('<');
    const [a, b] = back ? [m[3], m[1]] : [m[1], m[3]];
    person(a); person(b);
    if (messages.length < MAX) messages.push({ a, b, label: clean(m[4] ?? ''), dashed: m[2].includes('--') });
  }
  if (!people.length) return [];
  const gap = 220, top = 56, step = 56, height = top + (messages.length + 1) * step;
  const x = (id: string) => at.x + people.findIndex((p) => p.id === id) * gap + 70;
  const out: Obj[] = people.slice(0, 30).flatMap((p) => [
    createObj('rect', { name: p.label, x: x(p.id) - 70, y: at.y, width: 140, height: 44, radius: 6, text: center(p.label) }),
    createObj('line', { name: `${p.label} lifeline`, x: x(p.id), y: at.y + 44, width: 0, height: height - 44, points: [[0, 0], [0, 1]], stroke: { color: '#8b8d98', width: 1, dash: 'dashed' } }),
  ]);
  messages.forEach((m, i) => {
    const from = x(m.a), to = x(m.b) + (m.a === m.b ? 60 : 0), y = at.y + top + (i + 0.75) * step;
    out.push(createObj('arrow', {
      x: Math.min(from, to), y, width: Math.abs(to - from), height: 0, points: from <= to ? [[0, 0], [1, 0]] : [[1, 0], [0, 0]],
      stroke: { color: '#1c1d21', width: 1.5, dash: m.dashed ? 'dashed' : 'solid' }, text: center(m.label, 13),
    }));
  });
  return out;
}

/** `A[Label]`, `A(Label)`, `A{Label}`, `A((Label))` or a bare name. */
function mermaidNode(token: string): Node | null {
  const m = /^\s*([\w.-]+)\s*(?:(\(\(|\(\[|\[\(|\[\[|\{\{|\[|\(|\{|>)\s*([\s\S]*?)\s*(?:\)\)|\]\)|\)\]|\]\]|\}\}|\]|\)|\}))?\s*(?::::\w+)?$/.exec(token);
  if (!m) return null;
  const [, id, open, label] = m;
  const type: ObjType = open === '((' ? 'ellipse' : open === '{' ? 'polygon' : 'rect';
  const over: Partial<Obj> = type === 'polygon' ? { sides: 4 } : open === '(' || open === '([' ? { radius: 30 } : type === 'rect' ? { radius: 6 } : {};
  return { id, label: clean(label ?? id), type, over };
}

function graph(nodes: Map<string, Node>, edges: Edge[], direction: 'down' | 'right', at: Point): Obj[] {
  if (!nodes.size) return [];
  let page: Page = createDoc().pages[0];
  const ids = new Map<string, string>();
  for (const n of [...nodes.values()].slice(0, MAX)) {
    const o = createObj(n.type, { x: at.x, y: at.y, width: n.type === 'polygon' ? 160 : 150, height: n.type === 'polygon' ? 96 : 60, ...n.over, name: n.label.slice(0, 40), text: center(n.label) });
    ids.set(n.id, o.id);
    page = cmd.addObj(page, o);
  }
  for (const e of edges.slice(0, MAX * 2)) {
    const a = ids.get(e.a), b = ids.get(e.b);
    if (!a || !b) continue;
    page = cmd.addObj(page, createObj('connector', {
      conn: { a: { id: a, side: 'auto', x: 0, y: 0 }, b: { id: b, side: 'auto', x: 0, y: 0 }, route: 'elbow', startHead: 'none', endHead: e.head === false ? 'none' : 'arrow' },
      ...(e.dashed ? { stroke: { color: '#1c1d21', width: 2, dash: 'dashed' as const } } : {}),
      ...(e.label ? { text: center(e.label, 13) } : {}),
    }));
  }
  page = layered(page, [...ids.values()], direction);
  return page.order.map((id) => page.objects[id]);
}

function mermaid(lines: string[], at: Point): Obj[] {
  const nodes = new Map<string, Node>(), edges: Edge[] = [];
  const note = (n: Node) => { if (!nodes.has(n.id) || n.label !== n.id) nodes.set(n.id, n); return n.id; };
  const direction = /\b(LR|RL)\b/.test(lines[0]) ? 'right' : 'down';
  for (const line of lines.slice(1).flatMap((l) => l.split(';'))) {
    if (!line.trim() || /^\s*(subgraph|end|classDef|class|style|linkStyle|click)\b/.test(line)) continue;
    // Splits at arrows, keeping each arrow and any label on it.
    const parts = line.split(/\s*((?:--\s+[^->|]+?\s+-->|-\.->|==>|-->|---|-\.-)(?:\s*\|[^|]*\|)?)\s*/);
    let before: string[] = [];
    for (let i = 0; i < parts.length; i += 2) {
      const here = parts[i].split('&').map(mermaidNode).filter((n): n is Node => !!n).map(note);
      const arrow = parts[i - 1];
      if (arrow) {
        const label = /\|([^|]*)\|/.exec(arrow)?.[1] ?? /^--\s+(.+?)\s+-->/.exec(arrow)?.[1];
        for (const a of before) for (const b of here) edges.push({ a, b, label: label ? clean(label) : undefined, dashed: arrow.startsWith('-.'), head: !/^(---|-\.-)(?!>)/.test(arrow) });
      }
      before = here;
    }
  }
  return graph(nodes, edges, direction, at);
}

function dot(source: string, at: Point): Obj[] {
  const nodes = new Map<string, Node>(), edges: Edge[] = [];
  const directed = /^\s*(strict\s+)?digraph/.test(source);
  const body = source.slice(source.indexOf('{') + 1, source.lastIndexOf('}'));
  const attrs = (s: string) => new Map([...s.matchAll(/(\w+)\s*=\s*("(?:[^"\\]|\\.)*"|[^,;\s\]]+)/g)].map((m) => [m[1], clean(m[2])]));
  const ensure = (id: string) => { if (!nodes.has(id)) nodes.set(id, { id, label: id, type: 'rect', over: { radius: 6 } }); };
  for (const statement of body.match(/(?:"(?:[^"\\]|\\.)*"|\[[^\]]*\]|[^;\n{}[\]"])+/g) ?? []) {
    const extra = attrs(/\[([^\]]*)\]/.exec(statement)?.[1] ?? '');
    const chain = statement.replace(/\[[^\]]*\]/g, '').split(/->|--/).map((s) => clean(s));
    if (!chain[0] || /=/.test(chain[0]) || /^(graph|node|edge|subgraph)\b/.test(chain[0])) continue;
    chain.filter(Boolean).forEach(ensure);
    if (chain.length === 1) {
      const shape = extra.get('shape');
      const type: ObjType = shape === 'ellipse' || shape === 'circle' ? 'ellipse' : shape === 'diamond' ? 'polygon' : 'rect';
      nodes.set(chain[0], { id: chain[0], label: extra.get('label') ?? chain[0], type, over: type === 'polygon' ? { sides: 4 } : type === 'rect' ? { radius: 6 } : {} });
    }
    for (let i = 1; i < chain.length; i++) edges.push({ a: chain[i - 1], b: chain[i], label: extra.get('label'), dashed: extra.get('style') === 'dashed', head: directed });
  }
  return graph(nodes, edges, /rankdir\s*=\s*"?LR/.test(body) ? 'right' : 'down', at);
}

export function diagramObjects(source: string, at: Point): Obj[] {
  const text = source.slice(0, 30_000).replace(/\r/g, '');
  const lines = text.split('\n').map((l) => l.trim()).filter((l) => l && !/^(%%|'|\/\/|#)/.test(l));
  let out: Obj[];
  if (/^(strict\s+)?(di)?graph\b[^{\n]*\{/.test(lines.join('\n'))) out = dot(lines.join('\n'), at);
  else if (/^(graph|flowchart)\b/.test(lines[0] ?? '')) out = mermaid(lines, at);
  else if (/^(sequenceDiagram|@startuml)/.test(lines[0] ?? '')) out = sequence(lines.slice(1).filter((l) => l !== '@enduml'), at);
  else {
    // Plain "A -> B" lines or an indented outline.
    const made = diagramFromText(createDoc().pages[0], text, at);
    out = made ? made.page.order.map((id) => made.page.objects[id]) : [];
  }
  if (!out.length) throw new Error('Nothing to draw. Start with "graph TD", "digraph {", "sequenceDiagram" or "@startuml".');
  return out;
}
