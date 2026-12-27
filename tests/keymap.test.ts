import { describe, expect, it } from 'vitest';
import { assignCombo, comboOf, translate } from '../src/model/keymap';
import { createDoc, createObj } from '../src/model/factory';
import { validateDoc } from '../src/model/validate';
import { toSvg } from '../src/export/svg';

const press = (key: string, p: Partial<{ ctrlKey: boolean; metaKey: boolean; shiftKey: boolean; altKey: boolean }> = {}) =>
  ({ key, ctrlKey: false, metaKey: false, shiftKey: false, altKey: false, ...p });

describe('changing any shortcut', () => {
  it('reads a key press as words', () => {
    expect(comboOf(press('z', { ctrlKey: true, shiftKey: true }))).toBe('Ctrl+Shift+Z');
    expect(comboOf(press('d', { metaKey: true }))).toBe('Ctrl+D');
    expect(comboOf(press('v'))).toBeNull();
    expect(comboOf(press('Control', { ctrlKey: true }))).toBeNull();
  });
  it('the new key does the command and the old one no longer does', () => {
    const mine = assignCombo({}, 'duplicate', 'Ctrl+J');
    expect(translate(press('j', { ctrlKey: true }), mine)).toBe('Ctrl+D');
    expect(translate(press('d', { ctrlKey: true }), mine)).toBeNull();
    expect(translate(press('s', { ctrlKey: true }), mine)).toBeUndefined();
  });
  it('taking another command’s key swaps the two, and going back to default forgets it', () => {
    const swapped = assignCombo({}, 'duplicate', 'Ctrl+S');
    expect(translate(press('d', { ctrlKey: true }), swapped)).toBe('Ctrl+S');
    expect(assignCombo(swapped, 'duplicate', 'Ctrl+D')).toEqual({});
  });
});

describe('line ends and corners', () => {
  const stroke = { color: '#000', width: 8, dash: 'solid' as const, cap: 'square' as const, join: 'miter' as const };
  const o = createObj('rect', { width: 50, height: 50, stroke });
  const page = { ...createDoc().pages[0], objects: { [o.id]: o }, order: [o.id] };
  it('survive saving', () => {
    const doc = createDoc();
    doc.pages[0] = page;
    expect(validateDoc(JSON.parse(JSON.stringify(doc))).pages[0].objects[o.id].stroke).toEqual(stroke);
  });
  it('show in SVG', () => {
    const svg = toSvg(page, { ids: [o.id], box: { x: 0, y: 0, width: 50, height: 50 }, background: null, images: {} } as never);
    expect(svg).toContain('stroke-linecap="square" stroke-linejoin="miter"');
  });
});
