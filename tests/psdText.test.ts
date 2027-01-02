import { describe, expect, it } from 'vitest';
import { readPsd } from '../src/model/psd';
import { typeLayerPsd } from './helpers/typePsd';

describe('type layers in a PSD', () => {
  it('keeps the words, size, colour and alignment', () => {
    const [layer] = readPsd(typeLayerPsd({ words: 'Hello\rWorld ✓', size: 24, scale: 2, rgb: [1, 0, 0], justification: 2 })).layers;
    expect(layer.text).toEqual({ content: 'Hello\nWorld ✓', size: 48, color: '#ff0000', align: 'center' });
  });
  it('leaves turned type as its picture', () => {
    const [layer] = readPsd(typeLayerPsd({ words: 'Up', size: 24, turn: 0.5 })).layers;
    expect(layer.text).toBeUndefined();
    expect(layer.pixels.width).toBe(60);
  });
});
