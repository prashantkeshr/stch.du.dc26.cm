// Reads printed handwriting on the device. Each letter is compared, as a cloud of points, with stored shapes
// and with the shapes this person has taught it.
export interface Pt { x: number; y: number }
export type Ink = Pt[];
export type Case = 'lower' | 'upper' | 'digits';
export interface Sample { char: string; points: Pt[] }

const POINTS = 40;

/** Strokes in a box one unit high; x is in the same units times 0.7. */
const g = (spec: string): number[][][] => spec.split('|').map((s) => s.trim().split(/\s+/).map((p) => p.split(',').map(Number)));
const arc = (cx: number, cy: number, rx: number, ry: number, from: number, to: number) =>
  Array.from({ length: 13 }, (_, i) => { const a = ((from + ((to - from) * i) / 12) * Math.PI) / 180; return `${(cx + rx * Math.cos(a)).toFixed(2)},${(cy + ry * Math.sin(a)).toFixed(2)}`; }).join(' ');

export const GLYPHS: Record<string, number[][][][]> = {
  A: [g('0,1 .5,0 1,1 | .22,.62 .78,.62')],
  B: [g(`0,0 0,1 | 0,0 ${arc(0.45, 0.25, 0.45, 0.25, -90, 90)} 0,.5 | 0,.5 ${arc(0.5, 0.75, 0.5, 0.25, -90, 90)} 0,1`)],
  C: [g(arc(0.55, 0.5, 0.55, 0.5, -45, -315))],
  D: [g(`0,0 0,1 | 0,0 ${arc(0.35, 0.5, 0.65, 0.5, -90, 90)} 0,1`)],
  E: [g('1,0 0,0 0,1 1,1 | 0,.5 .8,.5')],
  F: [g('1,0 0,0 0,1 | 0,.5 .8,.5')],
  G: [g(`${arc(0.55, 0.5, 0.55, 0.5, -45, -360)} .6,.5`)],
  H: [g('0,0 0,1 | 1,0 1,1 | 0,.5 1,.5')],
  I: [g('.5,0 .5,1'), g('.2,0 .8,0 | .5,0 .5,1 | .2,1 .8,1')],
  J: [g(`.8,0 .8,.7 ${arc(0.45, 0.7, 0.35, 0.3, 0, 180)}`)],
  K: [g('0,0 0,1 | 1,0 0,.55 1,1')],
  L: [g('0,0 0,1 .9,1')],
  M: [g('0,1 0,0 .5,.6 1,0 1,1')],
  N: [g('0,1 0,0 1,1 1,0')],
  O: [g(arc(0.5, 0.5, 0.5, 0.5, -90, 270))],
  P: [g(`0,1 0,0 ${arc(0.5, 0.27, 0.5, 0.27, -90, 90)} 0,.54`)],
  Q: [g(`${arc(0.5, 0.5, 0.5, 0.5, -90, 270)} | .6,.65 1,1`)],
  R: [g(`0,1 0,0 ${arc(0.5, 0.26, 0.5, 0.26, -90, 90)} 0,.52 1,1`)],
  S: [g(`${arc(0.5, 0.25, 0.48, 0.25, -30, -270)} ${arc(0.5, 0.75, 0.5, 0.25, -90, 150)}`)],
  T: [g('0,0 1,0 | .5,0 .5,1')],
  U: [g(`0,0 0,.65 ${arc(0.5, 0.65, 0.5, 0.35, 180, 0)} 1,0`)],
  V: [g('0,0 .5,1 1,0')],
  W: [g('0,0 .25,1 .5,.35 .75,1 1,0')],
  X: [g('0,0 1,1 | 1,0 0,1')],
  Y: [g('0,0 .5,.5 1,0 | .5,.5 .5,1')],
  Z: [g('0,0 1,0 0,1 1,1')],
  // Small letters, where they differ in shape from the capital.
  a: [g(`${arc(0.4, 0.68, 0.4, 0.32, -20, -340)} | .8,.36 .8,1`)],
  b: [g(`0,0 0,1 | 0,.68 ${arc(0.38, 0.68, 0.38, 0.32, -180, 180)}`)],
  d: [g(`${arc(0.4, 0.68, 0.4, 0.32, -20, -340)} | .8,0 .8,1`)],
  e: [g(`0,.65 .8,.65 ${arc(0.4, 0.65, 0.4, 0.33, 0, -310)}`)],
  g: [g(`${arc(0.4, 0.3, 0.4, 0.3, -20, -340)} | .8,0 .8,.75 ${arc(0.45, 0.75, 0.35, 0.25, 0, 160)}`)],
  h: [g(`0,0 0,1 | 0,.65 ${arc(0.4, 0.65, 0.4, 0.28, 180, 360)} .8,1`)],
  i: [g('.2,.35 .2,1 | .2,.05 .2,.1')],
  m: [g(`0,.4 0,1 | 0,.6 ${arc(0.25, 0.6, 0.25, 0.2, 180, 360)} .5,1 | .5,.6 ${arc(0.75, 0.6, 0.25, 0.2, 180, 360)} 1,1`)],
  n: [g(`0,.4 0,1 | 0,.65 ${arc(0.4, 0.65, 0.4, 0.25, 180, 360)} .8,1`)],
  q: [g(`${arc(0.4, 0.3, 0.4, 0.3, -20, -340)} | .8,0 .8,1 1,.85`)],
  r: [g(`0,.35 0,1 | 0,.65 ${arc(0.4, 0.65, 0.4, 0.3, 180, 320)}`)],
  t: [g('.35,0 .35,.85 .5,1 .7,.95 | 0,.3 .75,.3')],
  '0': [g(arc(0.5, 0.5, 0.36, 0.5, -90, 270))],
  '1': [g('.2,.22 .55,0 .55,1'), g('.2,.22 .55,0 .55,1 | .2,1 .9,1')],
  '2': [g(`${arc(0.5, 0.27, 0.45, 0.27, -170, 30)} 0,1 1,1`)],
  '3': [g(`${arc(0.45, 0.25, 0.45, 0.25, -150, 90)} ${arc(0.45, 0.75, 0.5, 0.25, -90, 150)}`)],
  '4': [g('.75,1 .75,0 0,.68 1,.68')],
  '5': [g(`.9,0 .1,0 .08,.45 ${arc(0.45, 0.69, 0.5, 0.31, -130, 150)}`)],
  '6': [g(`.8,0 .3,.3 .05,.65 ${arc(0.5, 0.72, 0.45, 0.28, 180, -180)}`)],
  '7': [g('0,0 1,0 .35,1')],
  '8': [g(`${arc(0.5, 0.25, 0.4, 0.25, 90, 450)} ${arc(0.5, 0.75, 0.48, 0.25, -90, 270)}`)],
  '9': [g(`${arc(0.5, 0.28, 0.45, 0.28, 0, 360)} .95,.28 .8,1`)],
  '-': [g('0,.5 .6,.5')],
};

const length = (s: Ink) => s.reduce((n, p, i) => (i ? n + Math.hypot(p.x - s[i - 1].x, p.y - s[i - 1].y) : 0), 0);

/** A letter as evenly spaced points, centred, with its longer side equal to one. */
export function sampleOf(strokes: Ink[]): Pt[] {
  const total = strokes.reduce((n, s) => n + length(s), 0) || 1;
  const step = total / (POINTS - 1);
  const out: Pt[] = [];
  let carry = 0;
  for (const s of strokes) {
    if (!s.length) continue;
    if (!out.length) out.push(s[0]);
    for (let i = 1; i < s.length; i++) {
      let a = s[i - 1];
      const b = s[i];
      let d = Math.hypot(b.x - a.x, b.y - a.y);
      while (carry + d >= step && d > 0) {
        const f = (step - carry) / d;
        a = { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f };
        out.push(a);
        d = Math.hypot(b.x - a.x, b.y - a.y);
        carry = 0;
      }
      carry += d;
    }
  }
  while (out.length < POINTS) out.push(out[out.length - 1] ?? { x: 0, y: 0 });
  out.length = POINTS;
  const xs = out.map((p) => p.x), ys = out.map((p) => p.y);
  const size = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) || 1;
  const cx = xs.reduce((a, b) => a + b, 0) / POINTS, cy = ys.reduce((a, b) => a + b, 0) / POINTS;
  return out.map((p) => ({ x: (p.x - cx) / size, y: (p.y - cy) / size }));
}

/** Pairs each point with the nearest unused one; earlier pairs count for more. */
function half(a: Pt[], b: Pt[], start: number): number {
  const used = new Array<boolean>(b.length).fill(false);
  let sum = 0;
  for (let k = 0; k < a.length; k++) {
    const p = a[(start + k) % a.length];
    let best = Infinity, at = 0;
    for (let j = 0; j < b.length; j++) {
      if (used[j]) continue;
      const d = (p.x - b[j].x) ** 2 + (p.y - b[j].y) ** 2;
      if (d < best) { best = d; at = j; }
    }
    used[at] = true;
    sum += (1 - k / a.length) * Math.sqrt(best);
  }
  return sum;
}

function distance(a: Pt[], b: Pt[]): number {
  let best = Infinity;
  for (let start = 0; start < a.length; start += 8) best = Math.min(best, half(a, b, start), half(b, a, start));
  // Writing order settles look-alikes such as 2 and 7; it counts less than shape, as people differ.
  let forward = 0, back = 0;
  for (let i = 0; i < a.length; i++) {
    forward += Math.hypot(a[i].x - b[i].x, a[i].y - b[i].y);
    back += Math.hypot(a[i].x - b[b.length - 1 - i].x, a[i].y - b[b.length - 1 - i].y);
  }
  // Where a mark starts and ends is a strong clue.
  const gap = (p: Pt, q: Pt) => Math.hypot(p.x - q.x, p.y - q.y);
  const n = a.length - 1;
  const ends = Math.min(gap(a[0], b[0]) + gap(a[n], b[n]), gap(a[0], b[n]) + gap(a[n], b[0]));
  return best + Math.min(forward, back) * 0.15 + ends * 2;
}

const scaled = (strokes: number[][][]): Ink[] => strokes.map((s) => s.map(([x, y]) => ({ x: x * 70, y: y * 100 })));
let library: Sample[] | null = null;
const builtIn = () => (library ??= Object.entries(GLYPHS).flatMap(([char, forms]) => forms.map((f) => ({ char, points: sampleOf(scaled(f)) }))));

const bounds = (strokes: Ink[]) => {
  const xs = strokes.flatMap((s) => s.map((p) => p.x)), ys = strokes.flatMap((s) => s.map((p) => p.y));
  return { left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) };
};

/** Groups strokes into letters, left to right: strokes that overlap or touch belong together. */
export function characters(strokes: Ink[]): { strokes: Ink[]; left: number; right: number }[] {
  const drawn = strokes.filter((s) => s.length);
  if (!drawn.length) return [];
  const all = bounds(drawn);
  const height = all.bottom - all.top || 1;
  const out: { strokes: Ink[]; left: number; right: number }[] = [];
  for (const s of [...drawn].sort((a, b) => bounds([a]).left - bounds([b]).left)) {
    const b = bounds([s]);
    const last = out[out.length - 1];
    if (last && b.left - last.right <= height * 0.05) {
      last.strokes.push(s);
      last.right = Math.max(last.right, b.right);
    } else out.push({ strokes: [s], left: b.left, right: b.right });
  }
  // Within a letter the strokes stay in the order they were written.
  for (const letter of out) letter.strokes.sort((a, b) => drawn.indexOf(a) - drawn.indexOf(b));
  return out;
}

const allowed = (char: string, mode: Case) => (mode === 'digits' ? /[0-9-]/ : mode === 'upper' ? /[A-Z-]/ : /[A-Za-z-]/).test(char);

/** The best reading, and other readings of the last letter. */
export function recognize(strokes: Ink[], mode: Case, taught: Sample[] = []): { text: string; others: string[] } {
  const letters = characters(strokes);
  if (!letters.length) return { text: '', others: [] };
  const height = Math.max(...letters.map((l) => { const b = bounds(l.strokes); return b.bottom - b.top; })) || 1;
  const cased = (c: string) => (mode === 'lower' ? c.toLowerCase() : c);
  let text = '', others: string[] = [];
  letters.forEach((letter, i) => {
    if (i && letter.left - letters[i - 1].right > height * 0.45) text += ' ';
    const b = bounds(letter.strokes);
    // A mark much smaller than the writing around it is a full stop.
    if (letters.length > 1 && Math.max(b.right - b.left, b.bottom - b.top) < height * 0.2) { text += '.'; others = [',']; return; }
    const points = sampleOf(letter.strokes);
    const best = new Map<string, number>();
    // A taught shape is this person's own, so it counts for more than a printed one.
    for (const [list, weight] of [[builtIn(), 1], [taught, 0.7]] as const)
      for (const s of list) {
        if (!taught.includes(s) && !allowed(s.char, mode)) continue;
        const d = distance(points, s.points) * weight;
        const char = cased(s.char);
        if (d < (best.get(char) ?? Infinity)) best.set(char, d);
      }
    const ranked = [...best].sort((a, b2) => a[1] - b2[1]).map(([c]) => c);
    text += ranked[0];
    others = ranked.slice(1, 5);
  });
  return { text, others };
}
