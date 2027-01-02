// How a brush behaves: what each touch looks like, how colours mix, and the grain of the paper.
export const MEDIA = [['plain', 'Plain paint'], ['watercolor', 'Watercolour'], ['oil', 'Oil paint'], ['pencil', 'Grainy pencil'], ['charcoal', 'Charcoal'], ['pixel', 'Pixel art']] as const;
export type Media = (typeof MEDIA)[number][0];
export const CURVES = ['off', 'even', 'soft', 'firm'] as const;
export type Curve = (typeof CURVES)[number];

/** Percentages, except the pressure curves and the name of the second tip. */
export interface Engine { flow: number; spacing: number; sizeJitter: number; angleJitter: number; colorJitter: number; scatter: number; grain: number; dual: string; sizeCurve: Curve; opacityCurve: Curve; flowCurve: Curve }
export const ENGINE: Engine = { flow: 100, spacing: 20, sizeJitter: 0, angleJitter: 0, colorJitter: 0, scatter: 0, grain: 0, dual: '', sizeCurve: 'even', opacityCurve: 'off', flowCurve: 'off' };

const GAMMA = { even: 1, soft: 0.5, firm: 2 };
export const curve = (kind: Curve, pressure: number) => (kind === 'off' ? 1 : Math.min(1, Math.max(0, pressure)) ** GAMMA[kind]);

export interface Dab { r: number; alpha: number; angle: number; dx: number; dy: number; /** turn of hue in degrees */ shift: number }
export function dabOf(e: Engine, radius: number, pressure: number, random: () => number): Dab {
  const swing = () => random() * 2 - 1;
  const size = e.sizeCurve === 'even' && pressure === 0.5 ? 1 : e.sizeCurve === 'off' ? 1 : 0.3 + 1.4 * curve(e.sizeCurve, pressure);
  return {
    r: Math.max(0.5, radius * size * (1 - (e.sizeJitter / 100) * random() * 0.9)),
    alpha: (e.flow / 100) * curve(e.flowCurve, pressure),
    angle: e.angleJitter ? swing() * Math.PI * (e.angleJitter / 100) : 0,
    dx: e.scatter ? swing() * radius * 2 * (e.scatter / 100) : 0,
    dy: e.scatter ? swing() * radius * 2 * (e.scatter / 100) : 0,
    shift: e.colorJitter ? swing() * 60 * (e.colorJitter / 100) : 0,
  };
}

// Painters mix round a wheel where blue and yellow meet in green, unlike the screen's wheel.
const WHEEL: [screen: number, paint: number][] = [[0, 0], [30, 60], [60, 120], [120, 180], [240, 240], [285, 300], [360, 360]];
const along = (v: number, from: 0 | 1) => {
  const to = from ? 0 : 1, i = Math.max(1, WHEEL.findIndex((p) => p[from] >= v));
  const a = WHEEL[i - 1], b = WHEEL[i];
  return a[to] + ((v - a[from]) / (b[from] - a[from])) * (b[to] - a[to]);
};

export function toHsl(hex: string): [number, number, number] {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min, l = (max + min) / 2;
  if (!d) return [0, 0, l];
  const h = max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, d / (1 - Math.abs(2 * l - 1)), l];
}
export function fromHsl(h: number, s: number, l: number): string {
  const f = (n: number) => {
    const k = (n + (((h % 360) + 360) % 360) / 30) % 12;
    return Math.round(255 * (l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, '0');
  };
  return `#${f(0)}${f(8)}${f(4)}`;
}

export function mixPigment(a: string, b: string, t: number): string {
  if (t <= 0 || a === b) return a;
  if (t >= 1) return b;
  const x = toHsl(a), y = toHsl(b);
  // Greys have no hue of their own, so they only lighten or darken the other colour.
  const wa = (1 - t) * x[1], wb = t * y[1];
  const angle = (h: number) => (along(h, 0) * Math.PI) / 180;
  const vx = wa * Math.cos(angle(x[0])) + wb * Math.cos(angle(y[0])), vy = wa * Math.sin(angle(x[0])) + wb * Math.sin(angle(y[0]));
  const hue = along((((Math.atan2(vy, vx) * 180) / Math.PI) + 360) % 360, 1);
  // Opposite colours pull against each other and turn muddy, as paints do.
  const agree = wa + wb ? Math.hypot(vx, vy) / (wa + wb) : 0;
  return fromHsl(hue, (x[1] * (1 - t) + y[1] * t) * (0.35 + 0.65 * agree), (x[2] * (1 - t) + y[2] * t) * (0.9 + 0.1 * agree));
}

export function random(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}
export function noise(side: number, seed: number): Uint8Array {
  const next = random(seed);
  return Uint8Array.from({ length: side * side }, () => Math.floor(next() * 256));
}
