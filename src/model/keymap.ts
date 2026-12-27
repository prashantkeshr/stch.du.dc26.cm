// The Ctrl shortcuts, and the person's own choice for each. Tool letters are handled in ui/keys.
export const COMMAND_KEYS = [
  ['palette', 'Search every command', 'Ctrl+K'], ['undo', 'Undo', 'Ctrl+Z'], ['redo', 'Redo', 'Ctrl+Y'],
  ['selectAll', 'Select all', 'Ctrl+A'], ['duplicate', 'Duplicate', 'Ctrl+D'], ['group', 'Group', 'Ctrl+G'], ['ungroup', 'Ungroup', 'Ctrl+Shift+G'],
  ['save', 'Save a version', 'Ctrl+S'], ['export', 'Export', 'Ctrl+E'], ['find', 'Find and replace', 'Ctrl+H'], ['actual', 'Zoom to 100%', 'Ctrl+0'],
] as const;
export type Combos = Record<string, string>;
interface Press { key: string; ctrlKey: boolean; metaKey: boolean; shiftKey: boolean; altKey: boolean }

/** "Ctrl+Shift+Z" for a letter or digit held with Ctrl or ⌘; null for anything else. */
export function comboOf(e: Press): string | null {
  if (!(e.ctrlKey || e.metaKey) || e.altKey || !/^[a-z0-9]$/i.test(e.key)) return null;
  return `Ctrl+${e.shiftKey ? 'Shift+' : ''}${e.key.toUpperCase()}`;
}

const standard = (id: string) => COMMAND_KEYS.find((c) => c[0] === id)![2] as string;
export const comboFor = (mine: Combos, id: string) => mine[id] ?? standard(id);

/** Gives a command a combination; whoever had it takes the one being left. */
export function assignCombo(mine: Combos, id: string, combo: string): Combos {
  const old = comboFor(mine, id);
  const other = COMMAND_KEYS.find((c) => c[0] !== id && comboFor(mine, c[0]) === combo)?.[0];
  const next = { ...mine, [id]: combo, ...(other ? { [other]: old } : {}) };
  return Object.fromEntries(Object.entries(next).filter(([k, v]) => v !== standard(k)));
}

/** The standard combination a press now stands for, null if it was given away, undefined if untouched. */
export function translate(e: Press, mine: Combos): string | null | undefined {
  const combo = comboOf(e);
  if (!combo) return undefined;
  const chosen = Object.keys(mine).find((id) => mine[id] === combo);
  if (chosen) return standard(chosen);
  return Object.keys(mine).some((id) => standard(id) === combo) ? null : undefined;
}

const STORE = 'dsketch:combos';
export function loadCombos(): Combos {
  try {
    const raw = JSON.parse(localStorage.getItem(STORE) ?? '{}') as Record<string, unknown>;
    return Object.fromEntries(COMMAND_KEYS.flatMap(([id]) => (typeof raw[id] === 'string' && /^Ctrl\+(Shift\+)?[A-Z0-9]$/.test(raw[id] as string) ? [[id, raw[id] as string]] : [])));
  } catch { return {}; }
}
export function saveCombos(mine: Combos) {
  try { localStorage.setItem(STORE, JSON.stringify(mine)); } catch { /* private mode: keeps for this visit only */ }
}
