// Slide transitions and entrance animations, as keyframes shared by the player and the web export.
export const TRANSITIONS = ['fade', 'slide', 'zoom'] as const;
export const ENTRANCES = ['fade', 'rise', 'pop'] as const;
export type Effect = (typeof TRANSITIONS)[number] | (typeof ENTRANCES)[number];
export const DURATION = 450;
export const STAGGER = 180;

const FRAMES: Record<Effect, [Record<string, string | number>, Record<string, string | number>]> = {
  fade: [{ opacity: 0 }, { opacity: 1 }],
  slide: [{ opacity: 0, translate: '6% 0' }, { opacity: 1, translate: '0 0' }],
  zoom: [{ opacity: 0, scale: 0.92 }, { opacity: 1, scale: 1 }],
  rise: [{ opacity: 0, translate: '0 24px' }, { opacity: 1, translate: '0 0' }],
  pop: [{ opacity: 0, scale: 0.8 }, { opacity: 1, scale: 1 }],
};

export const entrance = (name: Effect | undefined) => (name ? FRAMES[name] ?? null : null);

export const keyframeCss = () => (Object.keys(FRAMES) as Effect[])
  .map((name) => `@keyframes m-${name}{${FRAMES[name].map((f, i) => `${i ? 'to' : 'from'}{${Object.entries(f).map(([k, v]) => `${k}:${v}`).join(';')}}`).join('')}}`)
  .join('\n');
