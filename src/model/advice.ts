// Simple, local checks of a board: writing slips, near-miss alignment, unreadable text, fit and font pairs.
import * as cmd from '../store/commands';
import type { Obj, Page, TextStyle } from './types';

/** Returns the corrected words and what was changed. */
export function writingHints(text: string): [string, string[]] {
  const notes: string[] = [];
  const fix = (pattern: RegExp, by: string | ((...m: string[]) => string), note: string) => {
    const next = text.replace(pattern, by as never);
    if (next !== text) { text = next; notes.push(note); }
  };
  fix(/\b([A-Za-z]+)( +\1\b)+/gi, '$1', 'A word was repeated');
  fix(/(\S)  +(?=\S)/g, '$1 ', 'Extra spaces');
  fix(/ +([,.!?;:])/g, '$1', 'Space before punctuation');
  fix(/\b([Aa]) (?=[aeio]\w)/g, '$1n ', '“a” before a vowel');
  fix(/(^|[.!?] +)([a-z])/g, (_, before, letter) => before + letter.toUpperCase(), 'Sentence should start with a capital');
  fix(/\bi\b/g, 'I', '“I” is a capital');
  return [text, notes];
}

const luminance = (hex: string) => {
  const full = hex.length === 4 ? hex.replace(/#(.)(.)(.)/, '#$1$1$2$2$3$3') : hex;
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(full.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

export interface Tip { kind: 'align' | 'tiny' | 'contrast' | 'writing'; id: string; message: string; fix: (page: Page) => Page }

const HEX = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;

export function boardTips(page: Page): Tip[] {
  const tips: Tip[] = [];
  const all = Object.values(page.objects).filter((o) => o.visible && !o.locked);
  // Edges that miss each other by a few units were almost certainly meant to line up.
  const moved = new Set<string>();
  for (const axis of ['x', 'y'] as const) {
    const sorted = all.filter((o) => o.type !== 'connector' && o.type !== 'path' && !o.rotation).sort((a, b) => a[axis] - b[axis]);
    for (let i = 1; i < sorted.length && tips.length < 20; i++) {
      const a = sorted[i - 1], b = sorted[i], off = b[axis] - a[axis];
      if (off > 0.5 && off <= 6 && a.parentId === b.parentId && !moved.has(b.id)) {
        moved.add(b.id);
        tips.push({ kind: 'align', id: b.id, message: `${b.name} is ${Math.round(off)} off the ${axis === 'x' ? 'left' : 'top'} edge of ${a.name}.`,
          fix: (p) => cmd.move(p, [b.id], axis === 'x' ? -off : 0, axis === 'y' ? -off : 0) });
      }
    }
  }
  const restyle = (o: Obj, change: Partial<TextStyle>) => (p: Page) => cmd.patch(p, [o.id], (x) => ({ text: { ...x.text!, ...change } }));
  for (const o of all) {
    if (!o.text?.content) continue;
    if (o.text.size < 10) tips.push({ kind: 'tiny', id: o.id, message: `${o.name}: text of size ${o.text.size} is hard to read.`, fix: restyle(o, { size: 12 }) });
    const ink = o.type === 'text' ? o.fill : o.text.color ?? '#1c1d21';
    const paper = o.type === 'text' ? null : o.fill;
    if (ink && paper && HEX.test(ink) && HEX.test(paper) && contrast(ink, paper) < 3) {
      const better = contrast('#1c1d21', paper) > contrast('#ffffff', paper) ? '#1c1d21' : '#ffffff';
      tips.push({ kind: 'contrast', id: o.id, message: `${o.name}: the words are faint against the fill.`, fix: restyle(o, { color: better }) });
    }
    const [better, notes] = writingHints(o.text.content);
    if (notes.length) tips.push({ kind: 'writing', id: o.id, message: `${o.name}: ${notes.join(', ')}.`, fix: restyle(o, { content: better, runs: undefined }) });
  }
  return tips.slice(0, 60);
}

/** The largest size at which the words stay inside the box. */
export function fitSize(t: TextStyle, width: number, height: number, measure: (t: TextStyle) => (s: string) => number): number {
  const fits = (size: number) => {
    const style = { ...t, size };
    const m = measure(style);
    const lines = style.content.split('\n');
    // Whole words may wrap; a single word must not be wider than the box.
    if (lines.join(' ').split(/\s+/).some((w) => m(w) > width)) return false;
    const rows = lines.reduce((n, line) => n + Math.max(1, Math.ceil(m(line) / width)), 0);
    return rows * size * style.lineHeight <= height;
  };
  let low = 6, high = 400;
  while (low < high) {
    const mid = Math.ceil((low + high) / 2);
    if (fits(mid)) low = mid; else high = mid - 1;
  }
  return low;
}

export const FONT_PAIRS: [string, string, string][] = [
  ['Editorial', 'Source Serif 4 Variable', 'Instrument Sans Variable'],
  ['Modern', 'Space Grotesk Variable', 'Instrument Sans Variable'],
  ['Reading', 'Instrument Sans Variable', 'Source Serif 4 Variable'],
  ['Technical', 'Space Grotesk Variable', 'JetBrains Mono Variable'],
  ['Notebook', 'Caveat Variable', 'Instrument Sans Variable'],
];

/** Text of size 24 and up counts as a heading. */
export function pairFonts(page: Page, heading: string, body: string): Page {
  const ids = Object.values(page.objects).filter((o) => o.text && !o.locked).map((o) => o.id);
  return cmd.patch(page, ids, (o) => ({ text: { ...o.text!, font: o.text!.size >= 24 ? heading : body } }));
}
