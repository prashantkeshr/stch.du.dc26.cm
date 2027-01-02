import { describe, expect, it } from 'vitest';
import { expandDictionary, misspelt, suggest } from '../src/model/spell';
import aff_ from '../node_modules/dictionary-en-gb/index.aff?raw';
import dic_ from '../node_modules/dictionary-en-gb/index.dic?raw';

const aff = ['SFX S Y 2', 'SFX S 0 s [^y]', 'SFX S y ies y', 'SFX G Y 1', 'SFX G e ing e', 'PFX U Y 1', 'PFX U 0 un .', 'NOSUGGEST !'].join('\n');
const dic = ['10', 'at', 'see', 'or', 'cat/S', 'puppy/S', 'bake/GUS', 'London', 'receive', 'darn/!', "don't"].join('\n');

describe('spelling', () => {
  const words = expandDictionary(aff, dic);
  it('builds the word forms the rules allow', () => {
    for (const w of ['cats', 'puppies', 'baking', 'unbake', 'unbakes', 'London']) expect(words.known.has(w), w).toBe(true);
    expect(words.known.has('puppys')).toBe(false);
  });
  it('finds the wrong words and where they are, leaving names, numbers, links and initials alone', () => {
    const text = 'Cats recieve 3rd PUPPYS at london, see www.exmple.com or DON’T bakke';
    expect(misspelt(text, words).map((m) => [m.word, m.at])).toEqual([['recieve', 5], ['PUPPYS', 17], ['london', 27], ['bakke', 63]]);
  });
  it('offers near words, keeping the capital, and never the ones marked not to be offered', () => {
    expect(suggest('recieve', words)[0]).toBe('receive');
    expect(suggest('Catz', words)[0]).toBe('Cats');
    expect(suggest('london', words)).toContain('London');
    expect(suggest('darm', words)).not.toContain('darn');
  });
  it('works with the real dictionary', () => {
    const real = expandDictionary(aff_, dic_);
    expect(real.known.size).toBeGreaterThan(80_000);
    expect(misspelt("The colour of the neighbours' houses isn't what we're organising, it's 21st century.", real)).toEqual([]);
    expect(suggest('definately', real)).toContain('definitely');
    expect(suggest('seperate', real)[0]).toBe('separate');
    expect(suggest('recieve', real)[0]).toBe('receive');
  });
});
