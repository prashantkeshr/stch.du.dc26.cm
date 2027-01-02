// What a pen, tablet or fingers are asking for, and the personal settings that shape it.
export interface InputSettings { softness: number; penOnly: boolean; tilt: boolean; taps: boolean }

export function cleanInput(raw: unknown): InputSettings {
  const r = (raw ?? {}) as Record<string, unknown>;
  const softness = typeof r.softness === 'number' && Number.isFinite(r.softness) ? Math.max(-100, Math.min(100, r.softness)) : 0;
  return { softness, penOnly: r.penOnly === true, tilt: r.tilt !== false, taps: r.taps !== false };
}

const KEY = 'dsketch:input';
export function loadInput(): InputSettings {
  try { return cleanInput(JSON.parse(localStorage.getItem(KEY) ?? 'null')); } catch { return cleanInput(null); }
}
export const saveInput = (s: InputSettings) => localStorage.setItem(KEY, JSON.stringify(s));

/** Softness above 0 gives more line for less force; below 0 asks for a firmer hand. */
export const pressureCurve = (p: number, softness: number) => Math.max(0, Math.min(1, p)) ** (2 ** (-softness / 50));

/** The eraser end of a pen, its side button, or the tip. */
export function penButtons(button: number, buttons: number): 'draw' | 'erase' | 'pan' {
  if (button === 5 || buttons & 32) return 'erase';
  return buttons & 1 && buttons & 2 ? 'pan' : 'draw';
}

/** A leaning pencil marks wider, like shading with the side of the lead. */
export const tilted = (pressure: number, tiltX: number, tiltY: number) =>
  Math.min(1, pressure * (1 + Math.min(1, Math.hypot(tiltX, tiltY) / 60)));

export function tapGesture(t: { fingers: number; ms: number; moved: number }): 'undo' | 'redo' | null {
  if (t.ms > 300 || t.moved > 12) return null;
  return t.fingers === 2 ? 'undo' : t.fingers === 3 ? 'redo' : null;
}

export type Twist = 'open' | 'turn' | 'zoom';
/** What a two-finger gesture is, decided once: a pinch that drifts round must not turn the board. */
export function twistGesture(now: Twist, byDeg: number, distRatio: number): Twist {
  if (now !== 'open') return now;
  if (Math.abs(distRatio - 1) > 0.15) return 'zoom';
  return Math.abs(byDeg) > 18 ? 'turn' : 'open';
}
