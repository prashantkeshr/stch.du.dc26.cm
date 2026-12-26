// Ready-built things to put on the board. All are ordinary shapes, so every part stays editable.
import qrcode from 'qrcode-generator';
import { createObj, textStyle } from './factory';
import type { Obj } from './types';

const box = (name: string, x: number, y: number, width: number, height: number, fill: string, over: Partial<Obj> = {}) =>
  createObj('rect', { name, x, y, width, height, fill, stroke: null, ...over });
const words = (content: string, x: number, y: number, width: number, size = 12, align: 'left' | 'center' = 'center', name = content) =>
  createObj('text', { name, x, y, width, height: size * 1.5, fill: '#2a2d38', text: textStyle({ content, size, align }) });

export function qrModules(data: string): boolean[][] {
  const qr = qrcode(0, 'M');
  qr.addData(data);
  qr.make();
  const n = qr.getModuleCount();
  return Array.from({ length: n }, (_, r) => Array.from({ length: n }, (_, c) => qr.isDark(r, c)));
}

export const CODE128 = ('212222 222122 222221 121223 121322 131222 122213 122312 132212 221213 221312 231212 112232 122132 122231 113222 123122 123221 223211 221132 221231 213212 223112 312131 311222 321122 321221 312212 322112 322211 212123 212321 232121 111323 131123 131321 112313 132113 132311 211313 231113 231311 112133 112331 132131 113123 113321 133121 313121 211331 231131 213113 213311 213131 311123 311321 331121 312113 312311 332111 314111 221411 431111 111224 111422 121124 121421 141122 141221 112214 112412 122114 122411 142112 142211 241211 221114 413111 241112 134111 111242 121142 121241 114212 124112 124211 411212 421112 421211 212141 214121 412121 111143 111341 131141 114113 114311 411113 411311 113141 114131 311141 411131 211412 211214 211232 2331112').split(' ');

/** Bar and gap widths, starting with a bar, for Code 128 set B. */
export function code128(data: string): number[] {
  const values = [...data].map((c) => c.charCodeAt(0) - 32);
  if (!values.length || values.some((v) => v < 0 || v > 94)) throw new Error('Barcodes take plain English letters, digits and punctuation.');
  const check = values.reduce((n, v, i) => n + v * (i + 1), 104) % 103;
  return [104, ...values, check, 106].flatMap((v) => [...CODE128[v]].map(Number));
}

const block = (x: number, y: number, w: number, h: number) => [{ u: x, v: y }, { u: x + w, v: y }, { u: x + w, v: y + h }, { u: x, v: y + h }];
const solid = (name: string, x: number, y: number, width: number, height: number, cells: [number, number, number, number][]) =>
  createObj('vector', { name, x, y, width, height, fill: '#111111', stroke: null, paths: cells.map((c) => ({ closed: true, nodes: block(...c) })) });

export function qrObjects(data: string, x: number, y: number): Obj[] {
  const m = qrModules(data), n = m.length, cells: [number, number, number, number][] = [];
  m.forEach((row, r) => {
    for (let c = 0; c < n; c++) {
      if (!row[c]) continue;
      let end = c;
      while (row[end + 1]) end++;
      cells.push([c / n, r / n, (end - c + 1) / n, 1 / n]);
      c = end;
    }
  });
  return [box('QR background', x, y, 200, 200, '#ffffff'), solid('QR code', x + 16, y + 16, 168, 168, cells)];
}

export function barcodeObjects(data: string, x: number, y: number): Obj[] {
  const widths = code128(data), total = widths.reduce((a, b) => a + b, 0), cells: [number, number, number, number][] = [];
  let at = 0;
  widths.forEach((w, i) => { if (i % 2 === 0) cells.push([at / total, 0, w / total, 1]); at += w; });
  const width = total * 2;
  return [box('Barcode background', x, y, width + 40, 120, '#ffffff'), solid('Barcode', x + 20, y + 12, width, 74, cells), words(data, x, y + 92, width + 40, 14)];
}

const SYMBOLS: Record<string, string> = {
  alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', epsilon: 'ε', theta: 'θ', lambda: 'λ', mu: 'μ', pi: 'π', rho: 'ρ', sigma: 'σ', phi: 'φ', omega: 'ω',
  Delta: 'Δ', Sigma: 'Σ', Omega: 'Ω', sum: '∑', prod: '∏', int: '∫', infty: '∞', partial: '∂', nabla: '∇', times: '×', div: '÷', pm: '±', cdot: '·',
  le: '≤', ge: '≥', ne: '≠', approx: '≈', equiv: '≡', to: '→', Rightarrow: '⇒', in: '∈', forall: '∀', exists: '∃', degree: '°',
};
const SUP: Record<string, string> = Object.fromEntries([...'0123456789+-=()ni'].map((c, i) => [c, '⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻⁼⁽⁾ⁿⁱ'[i]]));
const SUB: Record<string, string> = Object.fromEntries([...'0123456789+-=()'].map((c, i) => [c, '₀₁₂₃₄₅₆₇₈₉₊₋₌₍₎'[i]]));

/** A small part of LaTeX written out with Unicode characters. */
export function mathText(source: string): string {
  const wrap = (s: string) => (s.length > 1 ? `(${s})` : s);
  let out = source.replace(/\\([A-Za-z]+)/g, (all, name) => SYMBOLS[name] ?? all);
  for (let i = 0; i < 4; i++) {
    out = out.replace(/\\sqrt\{([^{}]*)\}/g, (_, a) => `√${wrap(a)}`);
    out = out.replace(/\\frac\{([^{}]*)\}\{([^{}]*)\}/g, (_, a, b) => `${wrap(a)}/${wrap(b)}`);
  }
  const script = (map: Record<string, string>, mark: string) => (_: string, a?: string, b?: string) => {
    const s = a ?? b!;
    return [...s].every((c) => map[c]) ? [...s].map((c) => map[c]).join('') : `${mark}(${s})`;
  };
  return out.replace(/\^\{([^{}]*)\}|\^(\S)/g, script(SUP, '^')).replace(/_\{([^{}]*)\}|_(\S)/g, script(SUB, '_'));
}

export function calendar(year: number, month: number, x: number, y: number): Obj[] {
  const first = new Date(Date.UTC(year, month, 1)), count = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const lead = (first.getUTCDay() + 6) % 7, cell = 56;
  const title = `${['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][first.getUTCMonth()]} ${first.getUTCFullYear()}`;
  return [
    words(title, x, y, cell * 7, 20),
    ...['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d, i) => words(d, x + i * cell, y + 36, cell)),
    ...Array.from({ length: count }, (_, i) => {
      const at = i + lead;
      return createObj('rect', { name: `Day ${i + 1}`, x: x + (at % 7) * cell, y: y + 60 + Math.floor(at / 7) * cell, width: cell, height: cell, fill: '#ffffff', stroke: { color: '#c6cad8', width: 1, dash: 'solid' }, text: textStyle({ content: String(i + 1), size: 12, align: 'center' }) });
    }),
  ];
}

/** One task per line: name, start date (YYYY-MM-DD), number of days. */
export function ganttObjects(source: string, x: number, y: number): Obj[] {
  const tasks = source.split('\n').flatMap((line) => {
    const m = /^\s*(.+?)\s*,\s*(\d{4}-\d{2}-\d{2})\s*,\s*(\d+)\s*$/.exec(line);
    const at = m ? Date.parse(m[2]) / 86400000 : NaN;
    return Number.isFinite(at) ? [{ name: m![1].slice(0, 40), at, days: Math.max(1, Math.min(3650, Number(m![3]))) }] : [];
  }).slice(0, 30);
  if (!tasks.length) return [];
  const first = Math.min(...tasks.map((t) => t.at)), span = Math.max(...tasks.map((t) => t.at + t.days)) - first;
  const day = 540 / span;
  const date = (d: number) => new Date(d * 86400000).toISOString().slice(5, 10);
  return [
    words(date(first), x + 130, y, 60, 11, 'left', 'Start date'), words(date(first + span), x + 640, y, 60, 11, 'left', 'End date'),
    ...tasks.flatMap((t, i) => [
      words(t.name, x, y + 24 + i * 32 + 3, 122, 13, 'left'),
      box(`Bar ${t.name}`, x + 130 + (t.at - first) * day, y + 24 + i * 32, t.days * day, 22, '#2f4fe0', { radius: 4 }),
    ]),
  ];
}

export function mockup(kind: 'phone' | 'browser' | 'laptop', x: number, y: number): Obj[] {
  const screen = (sx: number, sy: number, w: number, h: number) => box('Screen', sx, sy, w, h, '#ffffff', { radius: 4 });
  if (kind === 'phone') return [box('Phone body', x, y, 280, 580, '#1b1c22', { radius: 36 }), screen(x + 12, y + 12, 256, 556), box('Camera', x + 100, y + 22, 80, 18, '#1b1c22', { radius: 9 })];
  if (kind === 'browser')
    return [box('Window', x, y, 720, 460, '#e4e6ee', { radius: 10 }), screen(x + 4, y + 44, 712, 412),
      ...['#e5534b', '#e0a526', '#2fa56a'].map((c, i) => box('Window button', x + 16 + i * 20, y + 16, 12, 12, c, { radius: 6 })),
      box('Address bar', x + 90, y + 10, 540, 24, '#ffffff', { radius: 12 })];
  return [box('Lid', x + 60, y, 600, 390, '#1b1c22', { radius: 16 }), screen(x + 74, y + 14, 572, 362), box('Base', x, y + 390, 720, 22, '#b9bdcb', { radius: 8 })];
}
