// A small Python-like drawing language, read and run here. Nothing is ever handed to JavaScript to
// evaluate: the only things a program can reach are its own variables and the commands below.
import { createObj, textStyle } from './factory';
import { fromWorld } from './path';
import type { Obj, Point } from './types';

type Value = number | string | boolean | null | Value[];
type Expr =
  | { t: 'lit'; v: Value } | { t: 'name'; n: string } | { t: 'list'; items: Expr[] }
  | { t: 'un'; op: string; a: Expr } | { t: 'bin'; op: string; a: Expr; b: Expr }
  | { t: 'call'; n: string; args: Expr[] } | { t: 'index'; a: Expr; i: Expr };
type Stmt = { line: number } & (
  | { t: 'expr'; e: Expr } | { t: 'set'; n: string; op: string; e: Expr }
  | { t: 'if'; test: Expr; then: Stmt[]; other: Stmt[] } | { t: 'while'; test: Expr; body: Stmt[] }
  | { t: 'for'; n: string; of: Expr; body: Stmt[] } | { t: 'def'; n: string; params: [string, Expr?][]; body: Stmt[] }
  | { t: 'return'; e?: Expr } | { t: 'break' } | { t: 'continue' } | { t: 'pass' });

const MAX_STEPS = 200_000, MAX_SHAPES = 2000, MAX_POINTS = 50_000, MAX_DEPTH = 100, MAX_LIST = 10_000;

export const INKS: Record<string, string> = {
  black: '#1c1d21', white: '#ffffff', red: '#e5484d', green: '#30a46c', blue: '#2f6fed', yellow: '#ffd60a', gold: '#f5b700', orange: '#f76b15',
  purple: '#8e4ec6', pink: '#e93d82', brown: '#8b5e3c', grey: '#8b8d98', gray: '#8b8d98', cyan: '#00a2c7', navy: '#1d2f6f', teal: '#12a594', skyblue: '#7ce2fe', lime: '#99d52a',
};

class Mistake extends Error {}
const fail = (line: number, what: string): never => { throw new Mistake(`Line ${line}: ${what}`); };

// ---- reading ----
const TOKEN = /\s*(?:(#.*)|(\d+\.?\d*|\.\d+)|("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')|([A-Za-z_]\w*)|(\*\*|\/\/|==|!=|<=|>=|\+=|-=|\*=|\/=|[-+*/%<>=(),:\[\]]))/y;
interface Tok { k: 'num' | 'str' | 'name' | 'op'; v: string }
interface Line { n: number; indent: number; toks: Tok[] }

function lex(source: string): Line[] {
  const lines: Line[] = [];
  let open = 0;
  source.replace(/\r/g, '').replace(/\t/g, '    ').split('\n').forEach((text, i) => {
    const toks: Tok[] = [];
    TOKEN.lastIndex = 0;
    while (TOKEN.lastIndex < text.length && text.slice(TOKEN.lastIndex).trim()) {
      const m = TOKEN.exec(text);
      if (!m) fail(i + 1, `cannot read "${text.slice(TOKEN.lastIndex).trim().slice(0, 12)}"`);
      const [, comment, num, str, name, op] = m!;
      if (comment) break;
      if (num) toks.push({ k: 'num', v: num });
      else if (str) toks.push({ k: 'str', v: str.slice(1, -1).replace(/\\(.)/g, '$1') });
      else if (name) toks.push({ k: 'name', v: name });
      else toks.push({ k: 'op', v: op });
    }
    if (!toks.length) return;
    if (open) lines[lines.length - 1].toks.push(...toks);
    else lines.push({ n: i + 1, indent: text.length - text.trimStart().length, toks });
    for (const t of toks) if (t.k === 'op') open += '(['.includes(t.v) ? 1 : ')]'.includes(t.v) ? -1 : 0;
  });
  return lines;
}

function parse(source: string): Stmt[] {
  const lines = lex(source);
  let at = 0, toks: Tok[] = [], p = 0, line = 1, nest = 0;
  const is = (v: string) => toks[p] && toks[p].k !== 'str' && toks[p].v === v;
  const take = (v: string) => (is(v) ? (p++, true) : false);
  const need = (v: string) => { if (!take(v)) fail(line, `expected "${v}"`); };
  const name = () => {
    const t = toks[p++];
    if (!t || t.k !== 'name' || t.v.startsWith('__')) fail(line, 'expected a name');
    return t.v;
  };
  const LEVELS = [['or'], ['and'], ['==', '!=', '<', '>', '<=', '>='], ['+', '-'], ['*', '/', '//', '%']];
  const expr = (level = 0): Expr => {
    if (++nest > 200) fail(line, 'too many brackets');
    let a: Expr;
    if (level === 2 && take('not')) a = { t: 'un', op: 'not', a: expr(2) };
    else if (level === LEVELS.length) a = unary();
    else {
      a = expr(level + 1);
      while (toks[p] && toks[p].k !== 'str' && LEVELS[level].includes(toks[p].v)) { const op = toks[p++].v; a = { t: 'bin', op, a, b: expr(level + 1) }; }
    }
    nest--;
    return a;
  };
  const unary = (): Expr => {
    if (take('-')) return { t: 'un', op: '-', a: unary() };
    if (take('+')) return unary();
    let a = atom();
    while (take('[')) { a = { t: 'index', a, i: expr() }; need(']'); }
    return take('**') ? { t: 'bin', op: '**', a, b: unary() } : a;
  };
  const list = (close: string) => {
    const out: Expr[] = [];
    while (!take(close)) { out.push(expr()); if (!take(',')) { need(close); break; } }
    return out;
  };
  const atom = (): Expr => {
    const t = toks[p++];
    if (!t) return fail(line, 'something is missing at the end');
    if (t.k === 'num') return { t: 'lit', v: Number(t.v) };
    if (t.k === 'str') return { t: 'lit', v: t.v };
    if (t.v === '(') { const e = expr(); need(')'); return e; }
    if (t.v === '[') return { t: 'list', items: list(']') };
    if (t.k !== 'name' || t.v.startsWith('__')) return fail(line, `did not expect "${t.v}"`);
    if (t.v === 'True' || t.v === 'False') return { t: 'lit', v: t.v === 'True' };
    if (t.v === 'None') return { t: 'lit', v: null };
    return take('(') ? { t: 'call', n: t.v, args: list(')') } : { t: 'name', n: t.v };
  };
  const block = (indent: number): Stmt[] => {
    const out: Stmt[] = [];
    if (++nest > 200) fail(line, 'too deeply indented');
    while (at < lines.length && lines[at].indent >= indent) {
      if (lines[at].indent > indent) fail(lines[at].n, 'unexpected indent');
      out.push(statement());
    }
    nest--;
    return out;
  };
  const body = (indent: number): Stmt[] => {
    need(':');
    // Either on the same line, or indented below.
    if (p < toks.length) return [simple()];
    if (at >= lines.length || lines[at].indent <= indent) fail(line, 'expected an indented block');
    return block(lines[at].indent);
  };
  const simple = (): Stmt => {
    if (take('return')) return { t: 'return', line, e: p < toks.length ? expr() : undefined };
    for (const w of ['break', 'continue', 'pass'] as const) if (take(w)) return { t: w, line };
    if (is('import') || is('from') || is('class') || is('lambda')) fail(line, `"${toks[p].v}" is not part of this drawing language`);
    const next = toks[p + 1];
    if (toks[p]?.k === 'name' && next && ['=', '+=', '-=', '*=', '/='].includes(next.v) && next.k === 'op') {
      const n = name(), op = toks[p++].v;
      return { t: 'set', line, n, op, e: expr() };
    }
    const e = expr();
    if (p < toks.length) fail(line, `did not expect "${toks[p].v}"`);
    return { t: 'expr', line, e };
  };
  const statement = (): Stmt => {
    const here = lines[at++];
    toks = here.toks; p = 0; line = here.n;
    const n = line, indent = here.indent;
    if (take('if') || take('elif')) {
      const test = expr(), then = body(indent);
      let other: Stmt[] = [];
      const after = lines[at];
      if (after && after.indent === indent && after.toks[0].v === 'elif') other = [statement()];
      else if (after && after.indent === indent && after.toks[0].v === 'else') { at++; toks = after.toks; p = 1; line = after.n; other = body(indent); }
      return { t: 'if', line: n, test, then, other };
    }
    if (take('while')) { const test = expr(); return { t: 'while', line: n, test, body: body(indent) }; }
    if (take('for')) { const v = name(); need('in'); const of = expr(); return { t: 'for', line: n, n: v, of, body: body(indent) }; }
    if (take('def')) {
      const fn = name();
      need('(');
      const params: [string, Expr?][] = [];
      while (!take(')')) { const param = name(); params.push([param, take('=') ? expr() : undefined]); if (!take(',')) { need(')'); break; } }
      return { t: 'def', line: n, n: fn, params, body: body(indent) };
    }
    return simple();
  };
  return block(lines[0]?.indent ?? 0);
}

// ---- running ----
const hex = (v: number) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0');
function hsl(h: number, s: number, l: number) {
  const a = (s / 100) * Math.min(l / 100, 1 - l / 100);
  const f = (n: number) => { const k = (n + h / 30) % 12; return 255 * (l / 100 - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))); };
  return `#${hex(f(0))}${hex(f(8))}${hex(f(4))}`;
}

export function runTurtle(source: string, at: Point): Obj[] {
  if (source.length > 20_000) throw new Mistake('That program is too long.');
  const program = parse(source);
  const made: Obj[] = [];
  const turtle = { x: 0, y: 0, heading: 0, down: true, color: '#1c1d21', width: 2, fill: '#f5b700' };
  let trail: Point[] = [], filling = false, steps = 0, points = 0, line = 0, seed = 7;
  const bad = (what: string): never => fail(line, what);
  const num = (v: Value): number => (typeof v === 'number' && Number.isFinite(v) ? v : typeof v === 'boolean' ? Number(v) : bad('a number was needed'));
  const size = (v: Value) => Math.max(0, Math.min(1e5, num(v)));
  const ink = (v: Value): string => {
    const s = String(v).toLowerCase();
    return /^#([0-9a-f]{3}|[0-9a-f]{6})$/.test(s) ? s : Object.hasOwn(INKS, s) ? INKS[s] : bad(`unknown colour "${s}"`);
  };
  const add = (o: Obj) => { if (made.length >= MAX_SHAPES) bad(`more than ${MAX_SHAPES} shapes`); made.push(o); };
  const stroke = () => ({ color: turtle.color, width: turtle.width, dash: 'solid' as const });
  const here = () => ({ x: at.x + turtle.x, y: at.y + turtle.y });

  /** Makes the line walked so far into a shape of its own. */
  const flush = () => {
    if (trail.length > 1) {
      // A vector outline keeps corners sharp; a freehand stroke would round them off.
      add(createObj('vector', { name: 'Turtle line', stroke: turtle.width ? stroke() : null, fill: filling ? turtle.fill : null,
        ...fromWorld([{ closed: filling, nodes: trail.map((p) => ({ p })) }]) }));
    }
    trail = [];
  };
  const moveTo = (x: number, y: number) => {
    if (turtle.down || filling) {
      if (!trail.length) trail.push(here());
      turtle.x = x; turtle.y = y;
      if (++points > MAX_POINTS) bad('the drawing has too many points');
      trail.push(here());
    } else { flush(); turtle.x = x; turtle.y = y; }
  };
  const walk = (d: number) => moveTo(turtle.x + Math.cos((turtle.heading * Math.PI) / 180) * d, turtle.y + Math.sin((turtle.heading * Math.PI) / 180) * d);
  const shape = (type: 'rect' | 'ellipse' | 'polygon' | 'star', w: number, h: number, extra: Partial<Obj> = {}) => {
    const c = here();
    add(createObj(type, { x: c.x - w / 2, y: c.y - h / 2, width: w, height: h, stroke: stroke(), fill: filling ? turtle.fill : null, rotation: ((turtle.heading % 360) + 360) % 360, ...extra }));
  };
  const range = (args: Value[]): Value[] => {
    const [a, b, c] = args.map(num);
    const from = args.length > 1 ? a : 0, to = args.length > 1 ? b : a, step = c ?? 1;
    if (!step) bad('range needs a step other than 0');
    if ((to - from) / step > MAX_LIST) bad('that range is too big');
    const out: Value[] = [];
    for (let v = from; step > 0 ? v < to : v > to; v += step) out.push(v);
    return out;
  };
  const random = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

  const commands = new Map<string, (a: Value[]) => Value | void>();
  const def = (names: string, run: (a: Value[]) => Value | void) => names.split(' ').forEach((n) => commands.set(n, run));
  def('forward fd', (a) => walk(num(a[0])));
  def('backward back bk', (a) => walk(-num(a[0])));
  def('right rt', (a) => { turtle.heading += num(a[0]); });
  def('left lt', (a) => { turtle.heading -= num(a[0]); });
  def('setheading seth', (a) => { turtle.heading = num(a[0]); });
  def('penup pu up', () => { if (!filling) flush(); turtle.down = false; });
  def('pendown pd down', () => { turtle.down = true; });
  def('goto setpos', (a) => moveTo(num(a[0]), num(a[1])));
  def('home', () => { moveTo(0, 0); turtle.heading = 0; });
  def('color pencolor', (a) => { flush(); turtle.color = ink(a[0]); });
  def('fillcolor fill', (a) => { turtle.fill = ink(a[0]); });
  def('width pensize', (a) => { flush(); turtle.width = Math.min(200, size(a[0])); });
  def('begin_fill', () => { flush(); filling = true; });
  def('end_fill', () => { flush(); filling = false; });
  def('circle', (a) => shape('ellipse', size(a[0]) * 2, size(a[0]) * 2));
  def('dot', (a) => shape('ellipse', size(a[0] ?? 3) * 2, size(a[0] ?? 3) * 2, { fill: turtle.color, stroke: null }));
  def('ellipse', (a) => shape('ellipse', size(a[0]), size(a[1])));
  def('rect', (a) => shape('rect', size(a[0]), size(a[1] ?? a[0])));
  def('polygon', (a) => shape('polygon', size(a[1]) * 2, size(a[1]) * 2, { sides: Math.max(3, Math.min(60, Math.round(num(a[0])))) }));
  def('star', (a) => shape('star', size(a[1]) * 2, size(a[1]) * 2, { sides: Math.max(3, Math.min(60, Math.round(num(a[0])))) }));
  def('text write', (a) => {
    const content = String(a[0]).slice(0, 500), s = Math.max(4, Math.min(400, num(a[1] ?? 16))), c = here();
    add(createObj('text', { x: c.x, y: c.y, width: Math.max(20, content.length * s * 0.6), height: s * 1.4, fill: turtle.color, text: textStyle({ content, size: s }) }));
  });
  def('range', range);
  def('random', (a) => (a.length ? num(a[0]) + random() * (num(a[1]) - num(a[0])) : random()));
  def('randint', (a) => Math.floor(num(a[0]) + random() * (num(a[1]) - num(a[0]) + 1)));
  def('choice', (a) => (Array.isArray(a[0]) && a[0].length ? a[0][Math.floor(random() * a[0].length)] : bad('choice needs a list')));
  def('seed', (a) => { seed = (Math.abs(Math.floor(num(a[0]))) % 2147483646) + 1; });
  def('hsl', (a) => hsl(((num(a[0]) % 360) + 360) % 360, num(a[1] ?? 80), num(a[2] ?? 55)));
  def('len', (a) => (Array.isArray(a[0]) || typeof a[0] === 'string' ? a[0].length : bad('len needs a list or text')));
  def('str', (a) => String(a[0]).slice(0, 1000));
  def('int', (a) => Math.trunc(num(a[0])));
  def('round', (a) => Math.round(num(a[0])));
  def('abs', (a) => Math.abs(num(a[0])));
  def('sqrt', (a) => (num(a[0]) < 0 ? bad('square root of a negative') : Math.sqrt(num(a[0]))));
  def('sin', (a) => Math.sin((num(a[0]) * Math.PI) / 180));
  def('cos', (a) => Math.cos((num(a[0]) * Math.PI) / 180));
  def('min', (a) => Math.min(...(Array.isArray(a[0]) ? a[0] : a).map(num)));
  def('max', (a) => Math.max(...(Array.isArray(a[0]) ? a[0] : a).map(num)));

  const functions = new Map<string, Extract<Stmt, { t: 'def' }>>();
  const globals = new Map<string, Value>([['pi', Math.PI]]);
  type Scope = Map<string, Value>;
  const tick = () => { if (++steps > MAX_STEPS) bad('the program runs too long. Is a loop missing its end?'); };
  const truthy = (v: Value) => (Array.isArray(v) ? v.length > 0 : !!v);

  const value = (e: Expr, scope: Scope, depth: number): Value => {
    tick();
    switch (e.t) {
      case 'lit': return e.v;
      case 'name': return scope.has(e.n) ? scope.get(e.n)! : globals.has(e.n) ? globals.get(e.n)! : bad(`"${e.n}" is not defined`);
      case 'list': return e.items.map((i) => value(i, scope, depth));
      case 'index': {
        const a = value(e.a, scope, depth), i = num(value(e.i, scope, depth));
        if (!Array.isArray(a) && typeof a !== 'string') return bad('only lists and text can be indexed');
        return a[i < 0 ? a.length + i : i] ?? bad('index out of range');
      }
      case 'un': { const a = value(e.a, scope, depth); return e.op === 'not' ? !truthy(a) : -num(a); }
      case 'bin': {
        const a = value(e.a, scope, depth);
        if (e.op === 'and') return truthy(a) ? value(e.b, scope, depth) : a;
        if (e.op === 'or') return truthy(a) ? a : value(e.b, scope, depth);
        const b = value(e.b, scope, depth);
        if (e.op === '==') return a === b;
        if (e.op === '!=') return a !== b;
        if (e.op === '+' && typeof a === 'string' && typeof b === 'string') return a.length + b.length > 10_000 ? bad('that text is too long') : a + b;
        if (e.op === '+' && Array.isArray(a) && Array.isArray(b)) return a.length + b.length > MAX_LIST ? bad('that list is too long') : [...a, ...b];
        const x = num(a), y = num(b);
        if ((e.op === '/' || e.op === '//' || e.op === '%') && !y) bad('division by zero');
        const out: Record<string, number | boolean> = { '+': x + y, '-': x - y, '*': x * y, '/': x / y, '//': Math.floor(x / y), '%': ((x % y) + y) % y, '**': x ** y, '<': x < y, '>': x > y, '<=': x <= y, '>=': x >= y };
        return out[e.op];
      }
      case 'call': {
        const args = e.args.map((x) => value(x, scope, depth));
        const own = functions.get(e.n);
        if (own) {
          if (depth >= MAX_DEPTH) bad('functions call each other too deep');
          const local: Scope = new Map(own.params.map(([n, d], i) => [n, i < args.length ? args[i] : d ? value(d, scope, depth) : bad(`${e.n} needs "${n}"`)]));
          const out = exec(own.body, local, depth + 1);
          return out && typeof out === 'object' ? out.value : null;
        }
        const command = commands.get(e.n) ?? bad(`there is no command "${e.n}"`);
        return command(args) ?? null;
      }
    }
  };
  type Signal = 'break' | 'continue' | { value: Value } | null;
  function exec(list: Stmt[], scope: Scope, depth: number): Signal {
    for (const s of list) {
      line = s.line;
      tick();
      if (s.t === 'expr') value(s.e, scope, depth);
      else if (s.t === 'set') {
        let v = value(s.e, scope, depth);
        if (s.op !== '=') v = value({ t: 'bin', op: s.op[0], a: { t: 'name', n: s.n }, b: { t: 'lit', v } }, scope, depth);
        scope.set(s.n, v);
      } else if (s.t === 'def') functions.set(s.n, s);
      else if (s.t === 'if') { const out = exec(truthy(value(s.test, scope, depth)) ? s.then : s.other, scope, depth); if (out) return out; }
      else if (s.t === 'while' || s.t === 'for') {
        const items = s.t === 'for' ? value(s.of, scope, depth) : null;
        if (s.t === 'for' && !Array.isArray(items) && typeof items !== 'string') bad('for needs a range or a list');
        for (let i = 0; s.t === 'for' ? i < (items as Value[]).length : truthy(value(s.test, scope, depth)); i++) {
          tick();
          if (s.t === 'for') scope.set(s.n, (items as Value[])[i]);
          const out = exec(s.body, scope, depth);
          if (out === 'break') break;
          if (out && out !== 'continue') return out;
        }
      } else if (s.t === 'return') return { value: s.e ? value(s.e, scope, depth) : null };
      else if (s.t === 'break' || s.t === 'continue') return s.t;
    }
    return null;
  }

  exec(program, globals, 0);
  flush();
  return made;
}
