import { describe, expect, it } from 'vitest';
import { hexToHsla, hslaToHex, parseHex } from '../src/model/colour';

describe('colour picker', () => {
  it('reads short, long and see-through hex and refuses anything else', () => {
    expect(parseHex('F00')).toBe('#ff0000');
    expect(parseHex('#12ab34cd')).toBe('#12ab34cd');
    expect(parseHex('red')).toBeNull();
    expect(parseHex('#12345')).toBeNull();
  });
  it('goes to hue, saturation and lightness and back', () => {
    expect(hexToHsla('#ff0000')).toEqual({ h: 0, s: 100, l: 50, a: 100 });
    expect(hslaToHex({ h: 240, s: 100, l: 50, a: 100 })).toBe('#0000ff');
    expect(hslaToHex(hexToHsla('#1f9d6b80'))).toBe('#1f9d6b80');
  });
});
