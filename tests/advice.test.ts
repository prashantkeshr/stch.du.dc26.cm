import { describe, expect, it } from 'vitest';
import { createObj, createPage, textStyle } from '../src/model/factory';
import { boardTips, fitSize, pairFonts, writingHints } from '../src/model/advice';
import * as cmd from '../src/store/commands';

const box = (x: number, y: number, width: number, height: number) => ({ x, y, width, height });
const words = (content: string, extra: object = {}) => createObj('text', { ...box(0, 0, 200, 30), text: textStyle({ content, ...extra }) });
const measure = (t: { size: number }) => (s: string) => s.length * t.size * 0.5;

describe('writing slips', () => {
  it('finds repeated words, spacing, capitals and a/an, and offers the corrected text', () => {
    const [fixed, notes] = writingHints('the the cat  sat. it ate a apple');
    expect(fixed).toBe('The cat sat. It ate an apple');
    expect(notes.length).toBeGreaterThanOrEqual(4);
    expect(writingHints('All fine here.')[1]).toEqual([]);
  });
});

describe('board check', () => {
  it('spots near misses in alignment, tiny text and pale text, each with a fix', () => {
    const a = createObj('rect', box(0, 0, 100, 60));
    const b = createObj('rect', box(3, 200, 100, 60));
    const tiny = words('small print', { size: 7 });
    const pale = createObj('rect', { ...box(400, 0, 200, 80), fill: '#ffffff', text: textStyle({ content: 'faint', color: '#eeeeee' }) });
    let page = createPage();
    for (const o of [a, b, tiny, pale]) page = cmd.addObj(page, o);
    const tips = boardTips(page);
    expect(tips.map((t) => t.kind)).toEqual(expect.arrayContaining(['align', 'tiny', 'contrast']));
    const fixed = tips.find((t) => t.kind === 'align')!.fix(page);
    expect(fixed.objects[b.id].x).toBe(0);
    expect(tips.find((t) => t.kind === 'tiny')!.fix(page).objects[tiny.id].text!.size).toBe(12);
  });

  it('finds the largest text size that fits a box', () => {
    const size = fitSize(textStyle({ content: 'HELLO', size: 10, lineHeight: 1 }), 100, 50, measure);
    expect(size).toBe(40);
  });

  it('gives headings one font and body text another', () => {
    let page = createPage();
    const head = words('Title', { size: 32 }), body = words('Body', { size: 14 });
    for (const o of [head, body]) page = cmd.addObj(page, o);
    const next = pairFonts(page, 'Space Grotesk Variable', 'Source Serif 4 Variable');
    expect(next.objects[head.id].text!.font).toBe('Space Grotesk Variable');
    expect(next.objects[body.id].text!.font).toBe('Source Serif 4 Variable');
  });
});
