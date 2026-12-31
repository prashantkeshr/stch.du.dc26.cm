import editor from '../src/editor/Editor.tsx?raw';
import { describe, expect, it } from 'vitest';
import { MENU, MODES, firstMode, inMenu, inRail } from '../src/model/modes';
import { cleanUi } from '../src/ui/custom';

describe('modes', () => {
  it('shows everything in Everything, and anything not listed in every mode', () => {
    for (const label of Object.keys(MENU)) expect(inMenu('all', label)).toBe(true);
    for (const mode of MODES) expect(inMenu(mode, 'Save version')).toBe(true);
  });
  it('keeps photo work out of the whiteboard and meetings out of the studio', () => {
    expect(inMenu('board', 'Merge exposures (HDR)')).toBe(false);
    expect(inMenu('studio', 'Merge exposures (HDR)')).toBe(true);
    expect(inMenu('studio', 'Timer and voting')).toBe(false);
    expect(inRail('board', 'sticky')).toBe(true);
    expect(inRail('sketch', 'sticky')).toBe(false);
    expect(inRail('all', 'sticky')).toBe(true);
  });
  it('puts a menu tool on the toolbar in the same modes as its menu entry', () => {
    expect(inRail('studio', 'warp')).toBe(true);
    expect(inRail('board', 'warp')).toBe(false);
    expect(inRail('board', 'timer')).toBe(true);
    for (const mode of MODES) expect(inRail(mode, 'print')).toBe(true);
  });
  it('names only menu entries that exist', () => {
    for (const label of Object.keys(MENU)) expect(editor, label).toContain(label);
  });
  it('starts newcomers on the whiteboard and leaves returning people with everything', () => {
    expect(firstMode(false)).toBe('board');
    expect(firstMode(true)).toBe('all');
    expect(cleanUi({ mode: 'studio' }).mode).toBe('studio');
    expect(cleanUi({ mode: 'nonsense' }).mode).toBeUndefined();
  });
});
