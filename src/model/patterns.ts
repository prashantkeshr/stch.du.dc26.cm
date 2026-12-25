// Repeating fills and paper rulings. Each is one tile, drawn the same way on the canvas and in SVG.
export interface Tile { label: string; w: number; h: number; d: string; /** filled shapes rather than lines */ solid?: boolean; width?: number }

const dot = (x: number, y: number, r: number) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z`;
/** Scattered specks from a fixed seed, so a texture looks the same every time. */
function specks(n: number, size: number, r: number): string {
  let seed = 11;
  const next = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  return Array.from({ length: n }, () => dot(Math.round((1 + next() * (size - 2)) * 10) / 10, Math.round((1 + next() * (size - 2)) * 10) / 10, r)).join('');
}

export const PATTERNS = {
  hatch: { label: 'Diagonal lines', w: 10, h: 10, d: 'M-1 11L11 -1M-1 1L1 -1M9 11L11 9', width: 1.2 },
  crosshatch: { label: 'Cross-hatch', w: 10, h: 10, d: 'M-1 11L11 -1M-1 -1L11 11', width: 0.9 },
  stripes: { label: 'Stripes', w: 12, h: 12, d: 'M0 0h12v5H0z', solid: true },
  checks: { label: 'Checks', w: 16, h: 16, d: 'M0 0h8v8H0zM8 8h8v8H8z', solid: true },
  dots: { label: 'Dots', w: 10, h: 10, d: dot(5, 5, 1.6), solid: true },
  grid: { label: 'Grid', w: 14, h: 14, d: 'M0 0H14M0 0V14', width: 1 },
  bricks: { label: 'Bricks', w: 24, h: 16, d: 'M0 .5H24M0 8.5H24M6 .5V8.5M18 8.5V16.5', width: 1 },
  waves: { label: 'Waves', w: 24, h: 10, d: 'M0 5Q6 0 12 5T24 5', width: 1.1 },
  weave: { label: 'Canvas weave', w: 8, h: 8, d: 'M0 2H4M4 6H8M2 4V8M6 0V4', width: 1.4 },
  grain: { label: 'Paper grain', w: 40, h: 40, d: specks(55, 40, 0.55), solid: true },
  sand: { label: 'Sand', w: 48, h: 48, d: specks(40, 48, 1), solid: true },
} satisfies Record<string, Tile>;
export type PatternKind = keyof typeof PATTERNS;

export const PAPER_STYLES = {
  lined: { label: 'Lined', w: 32, h: 32, d: 'M0 31.5H32', width: 1 },
  squared: { label: 'Squared', w: 24, h: 24, d: 'M0 .5H24M.5 0V24', width: 1 },
  dotted: { label: 'Dotted', w: 24, h: 24, d: dot(12, 12, 1.2), solid: true },
  isometric: { label: 'Isometric', w: 48, h: 27.7, d: 'M0 0L48 27.7M0 27.7L48 0M0 0V27.7M24 0V27.7', width: 0.8 },
  music: { label: 'Music staves', w: 64, h: 96, d: 'M0 20.5H64M0 28.5H64M0 36.5H64M0 44.5H64M0 52.5H64', width: 1 },
  storyboard: { label: 'Storyboard', w: 340, h: 250, d: 'M20 20h300v170H20zM20 210H320M20 232H320', width: 1 },
} satisfies Record<string, Tile>;
export type PaperKind = keyof typeof PAPER_STYLES;

export const PAPER_INK = '#8c96b4';

export const isPattern = (k: unknown): k is PatternKind => typeof k === 'string' && Object.hasOwn(PATTERNS, k);
export const isPaper = (k: unknown): k is PaperKind => typeof k === 'string' && Object.hasOwn(PAPER_STYLES, k);

/** An SVG pattern element; `x` and `y` anchor the first tile. */
export function patternSvg(id: string, tile: Tile, color: string, scale: number, x = 0, y = 0): string {
  const look = tile.solid ? `fill="${color}"` : `fill="none" stroke="${color}" stroke-width="${tile.width ?? 1}"`;
  return `<pattern id="${id}" patternUnits="userSpaceOnUse" width="${tile.w}" height="${tile.h}" patternTransform="translate(${x} ${y}) scale(${scale})"><path d="${tile.d}" ${look}/></pattern>`;
}

const cache = new Map<string, HTMLCanvasElement>();

/** The same tile as a canvas fill. */
export function canvasPattern(ctx: CanvasRenderingContext2D, tile: Tile, color: string, scale: number, x = 0, y = 0): CanvasPattern | null {
  const key = `${tile.label}|${color}`;
  let img = cache.get(key);
  // Drawn at four times size so it stays sharp when zoomed in.
  const k = 4;
  if (!img) {
    img = document.createElement('canvas');
    img.width = Math.round(tile.w * k);
    img.height = Math.round(tile.h * k);
    const c = img.getContext('2d')!;
    c.scale(img.width / tile.w, img.height / tile.h);
    const path = new Path2D(tile.d);
    if (tile.solid) { c.fillStyle = color; c.fill(path); } else { c.strokeStyle = color; c.lineWidth = tile.width ?? 1; c.stroke(path); }
    cache.set(key, img);
  }
  const p = ctx.createPattern(img, 'repeat');
  p?.setTransform(new DOMMatrix().translate(x, y).scale((scale * tile.w) / img.width, (scale * tile.h) / img.height));
  return p;
}
