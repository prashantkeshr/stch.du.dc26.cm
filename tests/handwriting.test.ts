import { describe, expect, it } from 'vitest';
import { characters, GLYPHS, recognize, sampleOf, type Ink } from '../src/model/handwriting';

/** A letter as a person might write it: scaled, shifted and a little shaky. */
const write = (char: string, left: number, size = 80, wobble = 1.5): Ink[] =>
  GLYPHS[char][0].map((stroke, s) => stroke.flatMap(([x, y], i) => {
    const prev = stroke[i - 1];
    const steps = prev ? [0.25, 0.5, 0.75, 1] : [1];
    return steps.map((f, k) => {
      const [px, py] = prev ?? [x, y];
      const shake = Math.sin(i * 7 + k * 3 + s) * wobble;
      return { x: left + (px + (x - px) * f) * size * 0.7 + shake, y: (py + (y - py) * f) * size + shake };
    });
  }));
const word = (text: string) => { let x = 0; return text.split('').flatMap((c) => { if (c === ' ') { x += 70; return []; } const out = write(c, x); x += 76; return out; }); };

describe('reading handwriting', () => {
  it('reads every printed capital and digit it knows', () => {
    const wrong: string[] = [];
    for (const c of 'ABCDEFGHJKLMNPQRTUVWXY') if (recognize(write(c, 0), 'upper').text !== c) wrong.push(`${c}>${recognize(write(c, 0), 'upper').text}`);
    for (const c of '123456789') if (recognize(write(c, 0), 'digits').text !== c) wrong.push(`${c}>${recognize(write(c, 0), 'digits').text}`);
    expect(wrong).toEqual([]);
  });

  it('reads small letters as people print them', () => {
    const wrong: string[] = [];
    for (const c of 'abdeghmnqrt') { const got = recognize(write(c, 0), 'lower').text; if (got !== c) wrong.push(`${c}>${got}`); }
    expect(wrong).toEqual([]);
  });

  it('splits letters and words by the gaps between them', () => {
    expect(characters(word('HE LA'))).toHaveLength(4);
    expect(recognize(word('HE LA'), 'lower').text).toBe('he la');
  });

  it('learns how one person writes', () => {
    const tick: Ink[] = [[{ x: 0, y: 50 }, { x: 20, y: 80 }, { x: 60, y: 0 }]];
    expect(recognize(tick, 'upper').text).not.toBe('R');
    expect(recognize(tick, 'upper', [{ char: 'R', points: sampleOf(tick) }]).text).toBe('R');
  });

  it('offers other readings and nothing for an empty pad', () => {
    expect(recognize(write('O', 0), 'upper').others.length).toBeGreaterThan(0);
    expect(recognize([], 'upper')).toEqual({ text: '', others: [] });
  });
});
