// Rainbow and gradient ink: colours that repeat across the board, so they run on from stroke to stroke.
import type { Obj, Point } from './types';

export interface Ink { colors: string[]; /** board units before the colours repeat */ len: number; /** keeps a stroke's colours with it when it is moved */ phase: number }

export const INKS: [string, string[]][] = [
  ['Rainbow', ['#e53935', '#fb8c00', '#fdd835', '#43a047', '#1e88e5', '#5e35b1', '#d81b60']],
  ['Pastel', ['#ff9aa2', '#ffb347', '#f6d84c', '#77dd77', '#6ec6ff', '#b39ddb']],
  ['Sunset', ['#ff512f', '#f09819', '#ff5f6d', '#8e2de2']],
  ['Ocean', ['#0f4c81', '#1e88e5', '#00bcd4', '#26a69a']],
  ['Forest', ['#1b5e20', '#43a047', '#9ccc65', '#8d6e63']],
  ['Fire', ['#b71c1c', '#f4511e', '#ffb300', '#f4511e']],
  ['Candy', ['#ff4081', '#7c4dff', '#18c5e8', '#ff80ab']],
  ['Galaxy', ['#1a237e', '#6a1b9a', '#c2185b', '#3949ab']],
  ['Aurora', ['#00c853', '#00bfa5', '#2979ff', '#aa00ff']],
  ['Tropical', ['#ff6f00', '#ff1744', '#00c853', '#00b0ff']],
  ['Neon party', ['#ff00aa', '#aaff00', '#00f0ff', '#ff6a00']],
  ['Peacock', ['#004d40', '#00897b', '#1565c0', '#6a1b9a']],
  ['Gold', ['#8d6e00', '#d4a017', '#ffe27a', '#b8860b']],
  ['Silver', ['#546e7a', '#90a4ae', '#cfd8dc', '#78909c']],
];

// The colours run mostly left to right, as writing does.
const DIR = { x: 1 / Math.hypot(1, 0.35), y: 0.35 / Math.hypot(1, 0.35) };
const along = (p: Point) => p.x * DIR.x + p.y * DIR.y;
export const inkPhase = (start: Point, len: number) => ((along(start) % len) + len) % len;

/** The ink of a stroke, or null: recolouring a stroke turns it back into plain ink. */
export function inkOf(o: Pick<Obj, 'stroke' | 'meta'>): Ink | null {
  const raw = o.meta?.ink as Partial<Ink> | undefined;
  const colors = raw?.colors;
  if (!Array.isArray(colors) || colors.length < 2 || colors.length > 8 || !colors.every((c) => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c))) return null;
  if (o.stroke?.color.toLowerCase() !== colors[0].toLowerCase()) return null;
  const len = Number(raw!.len), phase = Number(raw!.phase);
  return { colors, len: Number.isFinite(len) ? Math.min(2000, Math.max(20, len)) : 260, phase: Number.isFinite(phase) ? phase : 0 };
}

/** The single colour a mix has at a place, for brushes that lay paint down dab by dab. Rounded to a few shades, which keeps tips quick to tint. */
export function colourAlong(colors: string[], len: number, at: Point): string {
  const t = ((((along(at) % len) + len) % len) / len) * colors.length;
  const i = Math.floor(t) % colors.length, part = Math.round((t - Math.floor(t)) * 24) / 24;
  const a = colors[i], b = colors[(i + 1) % colors.length];
  return `#${[1, 3, 5].map((k) => Math.round(parseInt(a.slice(k, k + 2), 16) * (1 - part) + parseInt(b.slice(k, k + 2), 16) * part).toString(16).padStart(2, '0')).join('')}`;
}

/** A straight gradient with enough repeats to cover `box`. */
export function inkGradient(ink: Ink, start: Point, box: { x: number; y: number; width: number; height: number }) {
  const reach = [along(box), along({ x: box.x + box.width, y: box.y }), along({ x: box.x, y: box.y + box.height }), along({ x: box.x + box.width, y: box.y + box.height })];
  const from = along(start) - ink.phase, lo = Math.min(...reach), hi = Math.max(...reach);
  // A huge stroke takes wider bands rather than thousands of colour stops.
  const len = ink.len * Math.max(1, Math.ceil((hi - lo) / ink.len / 60));
  const first = Math.floor((lo - from) / len + 1e-9), last = Math.max(first + 1, Math.ceil((hi - from) / len - 1e-9));
  const t0 = from + first * len, t1 = from + last * len, n = ink.colors.length, total = (last - first) * n;
  const stops: [number, string][] = Array.from({ length: total + 1 }, (_, i) => [i / total, ink.colors[i % n]]);
  return { x0: DIR.x * t0, y0: DIR.y * t0, x1: DIR.x * t1, y1: DIR.y * t1, stops };
}

/** Highlighter colours, light enough that words show through. */
export const MARKS: [string, string][] = [['yellow', '#ffd84d'], ['green', '#8ef07a'], ['blue', '#7fd4ff'], ['pink', '#ff9ecb'], ['orange', '#ffb266'], ['violet', '#c9a7ff']];
