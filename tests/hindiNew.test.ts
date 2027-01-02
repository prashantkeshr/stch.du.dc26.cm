import { describe, expect, it } from 'vitest';
import { inHindi } from '../src/ui/translate';
import { INKS } from '../src/model/gradientInk';

const NEW = [
  'Recent', 'My work', 'Show more', 'Show fewer', 'Gradient', 'Gradient on', 'Rainbow and gradient inks', 'Own mix', 'Use mix', 'Spread', 'Colour spread', 'Plain colour', 'Mix colour 1',
  'Dotted beads', 'Drop shadow', 'Outlined', 'Glitter',
  'Show pencil options', 'Show highlighter options', 'Show eraser options', 'Show fill options', 'Show paint options', 'Show pencil options. Drag to move it.',
  'Straight edge', 'Turn edge left', 'Turn edge right', 'Draw along the top edge. Drag the ruler itself to move it.',
  'Colours from this picture', 'Picture colours', 'Wrap words around things on top',
  'Import a GIF or video as frames', 'Reading the frames…', 'Import a DXF drawing', 'Level the view',
  'Spelling', 'Check spelling (English)', 'Ignore', 'No spelling mistakes found on this page.', 'Getting the word list…', 'Opening the HEIC photo…',
  'The first time, this downloads a 0.6 MB word list. Your words stay on this device.',
];

describe('the newest words in Hindi', () => {
  it('has every one of them', () => {
    expect([...NEW, ...INKS.map(([name]) => name)].filter((w) => inHindi(w) === w)).toEqual([]);
  });
  it('keeps the number on a button that counts', () => {
    expect(inHindi('Show more (12)')).toBe('और दिखाएँ (12)');
  });
});
