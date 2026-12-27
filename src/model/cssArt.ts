// CSS drawings: each rule with a size becomes one shape. A selector inside another is placed inside it.
// The CSS is only read as text; none of it is applied to the page.
import { createObj } from './factory';
import { INKS } from './turtle';
import type { Obj, Point } from './types';

const COLOUR = /#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3})\b|rgba?\([\d\s.,%]+\)|hsla?\([\d\s.,%]+\)|\b[a-z]+\b/gi;
function colour(v: string | undefined): string | null {
  for (const c of v?.match(COLOUR) ?? []) {
    if (/^(#|rgb|hsl)/i.test(c)) return c;
    if (Object.hasOwn(INKS, c.toLowerCase())) return INKS[c.toLowerCase()];
  }
  return null;
}

export function cssToObjects(css: string, at: Point): Obj[] {
  const made: Obj[] = [];
  const places = new Map<string, Point & { w: number; h: number }>();
  for (const [, selectors, body] of css.slice(0, 50_000).replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const props = new Map(body.split(';').map((d) => d.split(':')).filter((d) => d.length > 1).map(([k, ...v]) => [k.trim().toLowerCase(), v.join(':').trim()]));
    for (const selector of selectors.split(',').map((s) => s.trim().replace(/\s*>\s*|\s+/g, ' ')).filter(Boolean)) {
      if (made.length >= 500) break;
      const parent = places.get(selector.slice(0, Math.max(0, selector.lastIndexOf(' '))));
      const base = parent ?? { ...at, w: 0, h: 0 };
      const len = (name: string, of: number) => {
        const v = props.get(name), n = parseFloat(v ?? '');
        return Number.isFinite(n) ? Math.max(-1e5, Math.min(1e5, v!.endsWith('%') ? (n * of) / 100 : n)) : null;
      };
      const w = len('width', base.w) ?? 0, h = len('height', base.h) ?? 0;
      const x = base.x + (len('left', base.w) ?? (len('right', base.w) !== null ? base.w - w - len('right', base.w)! : 0));
      const y = base.y + (len('top', base.h) ?? (len('bottom', base.h) !== null ? base.h - h - len('bottom', base.h)! : 0));
      places.set(selector, { x, y, w, h });
      if (w <= 0 || h <= 0) continue;
      const radius = props.get('border-radius') ?? '';
      const round = radius.startsWith('50%') || radius.startsWith('100%');
      const background = props.get('background') ?? props.get('background-color') ?? props.get('background-image');
      const border = props.get('border');
      const o = createObj(round ? 'ellipse' : 'rect', {
        name: selector.slice(0, 60), x, y, width: w, height: h,
        fill: colour(background),
        stroke: border && !/^(none|0)\b/.test(border) ? { color: colour(border.replace(/\b(solid|dashed|dotted)\b|[\d.]+px/g, '')) ?? '#1c1d21', width: Math.min(200, parseFloat(border) || 1), dash: /dashed/.test(border) ? 'dashed' : /dotted/.test(border) ? 'dotted' : 'solid' } : null,
      });
      if (!round && parseFloat(radius)) o.radius = Math.min(parseFloat(radius), Math.min(w, h) / 2);
      const gradient = /linear-gradient\(([\s\S]*)\)/i.exec(background ?? '')?.[1];
      if (gradient) {
        const parts = gradient.split(/,(?![^(]*\))/).map((s) => s.trim());
        const angle = /deg$/.test(parts[0]) ? parseFloat(parts.shift()!) : 180;
        const inks = parts.map(colour).filter((c): c is string => !!c);
        if (inks.length > 1) {
          o.fill = inks[0];
          o.gradient = { type: 'linear', angle: (((angle - 90) % 360) + 360) % 360, stops: inks.slice(0, 8).map((c, i) => ({ at: i / (Math.min(8, inks.length) - 1), color: c })) };
        }
      }
      const turn = /rotate\((-?[\d.]+)deg\)/.exec(props.get('transform') ?? '');
      if (turn) o.rotation = ((Number(turn[1]) % 360) + 360) % 360;
      const opacity = parseFloat(props.get('opacity') ?? '');
      if (Number.isFinite(opacity)) o.opacity = Math.max(0, Math.min(1, opacity));
      if (o.fill || o.stroke) made.push(o);
    }
  }
  if (!made.length) throw new Error('No shapes found. Each rule needs a width, a height and a background or border.');
  return made;
}
