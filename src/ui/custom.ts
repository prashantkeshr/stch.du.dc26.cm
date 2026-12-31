// Personal look and layout, kept on this device.
import { MODES, type Mode } from '../model/modes';
export interface Ui {
  /** which set of tools is showing */
  mode?: Mode;
  accent?: string;
  /** tools taken off the toolbar (their keys still work) */
  hidden?: string[];
  side?: 'right';
  /** leave the panels alone while drawing */
  steady?: boolean;
  /** how many buttons sit side by side on the toolbar */
  columns?: 1 | 2 | 3 | 4;
  /** the toolbar's groups in the order chosen */
  bar?: string[][];
  contrast?: 'high';
  /** bigger words and buttons */
  size?: 'large' | 'larger';
  layout?: { dock: 'layers' | 'media' | 'shapes' | null; inspector: boolean };
  /** Alt+digit runs the command with this name */
  quick?: Record<string, string>;
}

const HEX = /^#[0-9a-f]{6}$/i;

export function cleanUi(raw: unknown): Ui {
  const r = (raw ?? {}) as Record<string, any>;
  const out: Ui = {};
  if (typeof r.accent === 'string' && HEX.test(r.accent)) out.accent = r.accent;
  if (Array.isArray(r.hidden)) out.hidden = r.hidden.filter((t: unknown) => typeof t === 'string');
  if (r.mode === 'all' || MODES.includes(r.mode)) out.mode = r.mode;
  if (r.side === 'right') out.side = 'right';
  if (r.steady === true) out.steady = true;
  if (r.columns === 1 || r.columns === 2 || r.columns === 3 || r.columns === 4) out.columns = r.columns;
  if (Array.isArray(r.bar)) out.bar = r.bar.slice(0, 12).filter(Array.isArray).map((g: unknown[]) => g.filter((id): id is string => typeof id === 'string').slice(0, 60));
  if (r.contrast === 'high') out.contrast = 'high';
  if (r.size === 'large' || r.size === 'larger') out.size = r.size;
  if (r.layout && typeof r.layout === 'object') out.layout = { dock: ['layers', 'media', 'shapes'].includes(r.layout.dock) ? r.layout.dock : null, inspector: !!r.layout.inspector };
  if (r.quick && typeof r.quick === 'object') out.quick = Object.fromEntries(Object.entries(r.quick).filter(([k, v]) => /^[1-9]$/.test(k) && typeof v === 'string' && v) as [string, string][]);
  return out;
}

/** The variables one accent colour replaces, with text on it dark or light as needed. */
export function accentVars(accent: string | undefined): Record<string, string> {
  if (!accent) return {};
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(accent.slice(i, i + 2), 16));
  const bright = 0.299 * r + 0.587 * g + 0.114 * b > 150;
  return { '--ink': accent, '--ink-soft': `color-mix(in srgb, ${accent} 16%, transparent)`, '--on-ink': bright ? '#111111' : '#ffffff' };
}

const KEY = 'dsketch:ui';
export function loadUi(): Ui {
  try { return cleanUi(JSON.parse(localStorage.getItem(KEY) ?? '{}')); } catch { return {}; }
}
export function applyAccent(accent: string | undefined) {
  const root = document.documentElement.style;
  for (const name of ['--ink', '--ink-soft', '--on-ink']) root.removeProperty(name);
  for (const [name, value] of Object.entries(accentVars(accent))) root.setProperty(name, value);
}
export function saveUi(ui: Ui) {
  localStorage.setItem(KEY, JSON.stringify(ui));
  applyLook(ui);
}
/** Accent, contrast and size, on the page as a whole. */
export function applyLook(ui: Ui) {
  applyAccent(ui.accent);
  const data = document.documentElement.dataset;
  if (ui.contrast) data.contrast = ui.contrast; else delete data.contrast;
  if (ui.size) data.size = ui.size; else delete data.size;
}
