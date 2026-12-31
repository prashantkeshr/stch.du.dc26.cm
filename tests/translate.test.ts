import { describe, expect, it } from 'vitest';
import { HINDI_PANELS } from '../src/ui/hindi';
import { inHindi } from '../src/ui/translate';

describe('Hindi in dialogs and panels', () => {
  it('translates a whole label, keeping the space around it, and leaves other words alone', () => {
    expect(inHindi('Paper size')).toBe('कागज़ का आकार');
    expect(inHindi(' Folder opacity ')).toBe(' फ़ोल्डर की पारदर्शिता ');
    expect(inHindi('Pencil')).toBe('पेंसिल');
    expect(inHindi('My holiday plan')).toBe('My holiday plan');
  });
  it('translates a slider label with its value', () => {
    expect(inHindi('Vibrance 40')).toBe('रंग की जान 40');
  });
  it('has Hindi for every entry', () => {
    for (const [en, hi] of Object.entries(HINDI_PANELS)) expect(hi, en).toMatch(/[\u0900-\u097F]/);
  });
});
