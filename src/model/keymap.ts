// The Ctrl shortcuts, and the person's own choice for each. Tool letters are handled in ui/keys.
export const COMMAND_KEYS = [
  ['palette', 'Search every command', 'Ctrl+K'], ['undo', 'Undo', 'Ctrl+Z'], ['redo', 'Redo', 'Ctrl+Y'],
  ['selectAll', 'Select all', 'Ctrl+A'], ['duplicate', 'Duplicate', 'Ctrl+D'], ['delete', 'Delete', 'Delete'], ['group', 'Group', 'Ctrl+G'], ['ungroup', 'Ungroup', 'Ctrl+Shift+G'],
  ['copyStyle', 'Copy style', 'Ctrl+Alt+C'], ['pasteStyle', 'Paste style', 'Ctrl+Alt+V'],
  ['forward', 'Bring forward', ']'], ['backward', 'Send backward', '['], ['front', 'Bring to front', 'Ctrl+]'], ['back', 'Send to back', 'Ctrl+['],
  ['save', 'Save a version', 'Ctrl+S'], ['export', 'Export', 'Ctrl+E'], ['print', 'Print', 'Ctrl+P'], ['find', 'Find and replace', 'Ctrl+H'],
  ['zoomIn', 'Zoom in', 'Ctrl+='], ['zoomOut', 'Zoom out', 'Ctrl+-'], ['actual', 'Zoom to 100%', 'Ctrl+0'], ['fit', 'Zoom to fit', 'Shift+1'], ['fitSelection', 'Zoom to selection', 'Shift+2'],
  ['shortcuts', 'Show keyboard shortcuts', '?'],
] as const;
export type Combos = Record<string, string>;
interface Press { key: string; code?: string; ctrlKey: boolean; metaKey: boolean; shiftKey: boolean; altKey: boolean }

const CODES: Record<string, string> = { BracketLeft: '[', BracketRight: ']', Equal: '=', Minus: '-', Comma: ',', Period: '.', Slash: '/', Semicolon: ';', Quote: "'", Backslash: '\\', Backquote: '`' };
const NAMED = /^(F([1-9]|1[0-2])|Delete|Insert|Home|End|PageUp|PageDown)$/;
/** Keys that do the same as a standard one. */
const ALIASES: Record<string, string> = { 'Ctrl+Shift+Z': 'Ctrl+Y', 'Ctrl+Shift+=': 'Ctrl+=' };

/**
 * A key press as words, such as "Ctrl+Shift+Z" or "Shift+1". Null for what cannot be a command:
 * a letter or digit on its own (those pick tools), Alt with a digit (quick keys), Tab, Escape, arrows.
 */
export function comboOf(e: Press): string | null {
  const ctrl = e.ctrlKey || e.metaKey;
  const coded = e.code?.match(/^(?:Key([A-Z])|Digit([0-9]))$/);
  let name: string | undefined;
  if (e.key === '?' && !ctrl && !e.altKey) return '?';
  if (/^[a-z0-9]$/i.test(e.key)) name = e.key.toUpperCase();
  else if (coded) name = coded[1] ?? coded[2];
  else if (e.code && CODES[e.code]) name = CODES[e.code];
  else if (e.key === 'Backspace') name = 'Delete';
  else if (NAMED.test(e.key) || Object.values(CODES).includes(e.key) || e.key === '+') name = e.key === '+' ? '=' : e.key;
  if (!name) return null;
  const word = /^[A-Z0-9]$/.test(name);
  if (word && !ctrl && !e.altKey && !e.shiftKey) return null;
  if (e.altKey && !ctrl && /^[0-9]$/.test(name)) return null;
  return `${ctrl ? 'Ctrl+' : ''}${e.altKey ? 'Alt+' : ''}${e.shiftKey ? 'Shift+' : ''}${name}`;
}

/** The key press a combination stands for. */
export function pressOf(combo: string) {
  const [, mods, name] = /^((?:Ctrl\+)?(?:Alt\+)?(?:Shift\+)?)(.+)$/.exec(combo)!;
  const code = /^[A-Z]$/.test(name) ? `Key${name}` : /^[0-9]$/.test(name) ? `Digit${name}` : Object.keys(CODES).find((c) => CODES[c] === name) ?? name;
  return { key: name.length === 1 ? name.toLowerCase() : name, code, ctrlKey: mods.includes('Ctrl'), metaKey: false, altKey: mods.includes('Alt'), shiftKey: mods.includes('Shift') };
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
  const pressed = comboOf(e);
  if (!pressed) return undefined;
  const combo = ALIASES[pressed] ?? pressed;
  const chosen = Object.keys(mine).find((id) => mine[id] === combo);
  if (chosen) return standard(chosen);
  return Object.keys(mine).some((id) => standard(id) === combo) ? null : undefined;
}

const STORE = 'dsketch:combos';
/** Only words that a real key press could have produced are read back. */
const valid = (combo: string) => combo.length <= 24 && /^((Ctrl\+)?(Alt\+)?(Shift\+)?)(.+)$/.test(combo) && comboOf(pressOf(combo)) === combo;
export function loadCombos(): Combos {
  try {
    const raw = JSON.parse(localStorage.getItem(STORE) ?? '{}') as Record<string, unknown>;
    return Object.fromEntries(COMMAND_KEYS.flatMap(([id]) => (typeof raw[id] === 'string' && valid(raw[id] as string) ? [[id, raw[id] as string]] : [])));
  } catch { return {}; }
}
export function saveCombos(mine: Combos) {
  try { localStorage.setItem(STORE, JSON.stringify(mine)); } catch { /* private mode: keeps for this visit only */ }
}
