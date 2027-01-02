// One brush stroke on its own canvas. The paint tool and the brush settings preview both draw through this.
import { savedTips, type Stamp } from '../model/brushes';
import { dabOf, ENGINE, fromHsl, noise, random, toHsl, type Engine, type Media } from '../model/brushEngine';

export const canvasOf = (width: number, height: number) => Object.assign(document.createElement('canvas'), { width, height });
type Ctx = CanvasRenderingContext2D;
const ctxOf = (c: HTMLCanvasElement) => c.getContext('2d') as Ctx;

/** What a medium does to the settings it is painted with. */
const MEDIA_ENGINE: Record<Media, Partial<Engine>> = {
  plain: {},
  watercolor: { grain: 25 },
  oil: { spacing: 8 },
  pencil: { grain: 70, flow: 70 },
  charcoal: { grain: 90, flow: 80, scatter: 8, angleJitter: 100 },
  // Hard square cells: nothing that would soften or shake them.
  pixel: { spacing: 20, flow: 100, grain: 0, scatter: 0, sizeJitter: 0, angleJitter: 0, dual: '', sizeCurve: 'off', flowCurve: 'off' },
};
export const engineFor = (media: Media, own?: Partial<Engine>): Engine => {
  const e = { ...ENGINE, ...own };
  const m = MEDIA_ENGINE[media];
  if (media === 'pixel') return { ...e, ...m };
  return { ...e, ...m, grain: Math.max(e.grain, m.grain ?? 0), scatter: Math.max(e.scatter, m.scatter ?? 0) };
};

const maskOf = (stamp: Stamp, color: string) => {
  const c = canvasOf(stamp.width, stamp.height), ctx = ctxOf(c), img = ctx.createImageData(stamp.width, stamp.height);
  const rgb = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16));
  stamp.alpha.forEach((a, i) => img.data.set([...rgb, a], i * 4));
  ctx.putImageData(img, 0, 0);
  return c;
};
/** Loose bristles, which leave streaks when dragged. */
function bristles(): Stamp {
  const side = 48, next = random(7), alpha = new Uint8Array(side * side);
  for (let b = 0; b < 70; b++) {
    const x = Math.floor(next() * (side - 4)) + 2, y = Math.floor(next() * (side - 4)) + 2;
    if (Math.hypot(x - side / 2, y - side / 2) > side / 2 - 2) continue;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) alpha[(y + dy) * side + x + dx] = 150 + Math.floor(next() * 105);
  }
  return { width: side, height: side, alpha };
}
const GRAIN = 128;
function grainCanvas(strength: number): HTMLCanvasElement {
  const k = strength / 100;
  return maskOf({ width: GRAIN, height: GRAIN, alpha: noise(GRAIN, 3).map((v) => 255 - v * k) }, '#000000');
}

export interface BrushStroke {
  /** one touch at a pixel position */
  dab(x: number, y: number, radius: number, pressure: number, color?: string): void;
  /** draws on the raw stroke canvas go through here when the brush is not made of touches */
  readonly raw: HTMLCanvasElement;
  /** the stroke as it should be laid on the layer, with the medium applied */
  result(): HTMLCanvasElement;
  grow(width: number, height: number, left: number, top: number): void;
}

export function brushStroke(opts: { width: number; height: number; color: string; media: Media; engine: Engine; hardness: number; tip: string; /** solid to the radius, soft outside it */ solid?: boolean; seed?: number; /** where the pixel-art grid starts */ origin?: { x: number; y: number } }): BrushStroke {
  const { media, engine, hardness } = opts;
  let raw = canvasOf(opts.width, opts.height);
  let out: HTMLCanvasElement | null = null;
  const next = random(opts.seed ?? Date.now() & 0xffff);
  const named = opts.tip ? savedTips().find((t) => t.name === opts.tip)?.stamp : undefined;
  const stamp = named ?? (media === 'oil' ? bristles() : undefined);
  const dual = engine.dual ? savedTips().find((t) => t.name === engine.dual)?.stamp : undefined;
  const tints = new Map<string, HTMLCanvasElement>();
  const tinted = (color: string) => tints.get(color) ?? tints.set(color, maskOf(stamp!, color)).get(color)!;
  const grain = engine.grain ? grainCanvas(engine.grain) : null;
  // what has been painted, so that effects need only look there
  let box = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };

  let origin = opts.origin ?? { x: 0, y: 0 };
  const dab = (x: number, y: number, radius: number, pressure: number, base = opts.color) => {
    const d = dabOf(engine, radius, pressure, next);
    // Colour varies in a few fixed steps, so tinted tips can be kept.
    let color = base;
    if (d.shift) { const [h, s, l] = toHsl(base); color = fromHsl(h + Math.round(d.shift / 10) * 10, s, l); }
    const pen = ctxOf(raw), px = x + d.dx, py = y + d.dy, edge = opts.solid ? d.r * 1.3 : d.r;
    pen.globalAlpha = d.alpha;
    if (media === 'pixel') {
      // The brush size is the cell size, and every touch fills whole cells.
      const s = Math.max(1, Math.round(radius * 2)), snap = (v: number, from: number) => Math.round(from) + Math.floor((v - from) / s) * s;
      pen.fillStyle = color;
      pen.fillRect(snap(x, origin.x), snap(y, origin.y), s, s);
    } else if (stamp) {
      const k = (d.r * 2) / Math.max(stamp.width, stamp.height);
      pen.save();
      pen.translate(px, py);
      pen.rotate(d.angle);
      pen.drawImage(tinted(color), (-stamp.width * k) / 2, (-stamp.height * k) / 2, stamp.width * k, stamp.height * k);
      pen.restore();
    } else {
      const g = pen.createRadialGradient(px, py, opts.solid ? d.r : d.r * hardness, px, py, edge);
      g.addColorStop(0, color);
      g.addColorStop(1, `${color}00`);
      pen.fillStyle = g;
      pen.beginPath();
      pen.arc(px, py, edge, 0, Math.PI * 2);
      pen.fill();
    }
    pen.globalAlpha = 1;
    box = { x0: Math.min(box.x0, px - edge), y0: Math.min(box.y0, py - edge), x1: Math.max(box.x1, px + edge), y1: Math.max(box.y1, py + edge) };
  };

  const result = () => {
    if (media === 'plain' && !grain && !dual) return raw;
    if (!out || out.width !== raw.width || out.height !== raw.height) out = canvasOf(raw.width, raw.height);
    const to = ctxOf(out);
    to.clearRect(0, 0, out.width, out.height);
    // Pencil brushes draw on the raw canvas directly, so then the whole of it is treated.
    const known = box.x1 > box.x0;
    const x = known ? Math.max(0, Math.floor(box.x0) - 8) : 0, y = known ? Math.max(0, Math.floor(box.y0) - 8) : 0;
    const w = Math.min(raw.width - x, known ? Math.ceil(box.x1 - x) + 16 : raw.width), h = Math.min(raw.height - y, known ? Math.ceil(box.y1 - y) + 16 : raw.height);
    if (w < 1 || h < 1) return out;
    const part = canvasOf(w, h), ctx = ctxOf(part);
    const copy = () => { const c = canvasOf(w, h); ctxOf(c).drawImage(raw, -x, -y); return c; };
    const layer = copy();
    if (media === 'watercolor') {
      // A thin spread wash, with pigment gathered along the drying edge.
      ctx.filter = 'blur(3px)';
      ctx.globalAlpha = 0.5;
      ctx.drawImage(layer, 0, 0);
      const rim = copy(), r = ctxOf(rim);
      r.globalCompositeOperation = 'destination-out';
      r.filter = 'blur(5px)';
      r.drawImage(layer, 0, 0);
      r.drawImage(layer, 0, 0);
      ctx.filter = 'none';
      ctx.globalAlpha = 0.85;
      ctx.drawImage(rim, 0, 0);
      ctx.globalAlpha = 1;
    } else ctx.drawImage(layer, 0, 0);
    if (media === 'oil') {
      // Thick paint catches the light on one side and casts shade on the other.
      for (const [off, tone, alpha] of [[2, '#ffffff', 0.45], [-2, '#000000', 0.35]] as const) {
        const side = copy(), s = ctxOf(side);
        s.globalCompositeOperation = 'destination-out';
        s.drawImage(layer, off, off);
        s.globalCompositeOperation = 'source-in';
        s.fillStyle = tone;
        s.fillRect(0, 0, w, h);
        ctx.globalCompositeOperation = 'source-atop';
        ctx.globalAlpha = alpha;
        ctx.drawImage(side, 0, 0);
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = 'source-over';
      }
    }
    const texture = (pattern: HTMLCanvasElement) => {
      ctx.save();
      ctx.globalCompositeOperation = 'destination-in';
      const fill = ctx.createPattern(pattern, 'repeat')!;
      // The grain belongs to the paper, so it stays put as the stroke grows.
      fill.setTransform(new DOMMatrix([1, 0, 0, 1, -x, -y]));
      ctx.fillStyle = fill;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    };
    if (grain) texture(grain);
    if (dual) texture(maskOf(dual, '#000000'));
    to.drawImage(part, x, y);
    return out;
  };

  return {
    dab,
    get raw() { return raw; },
    result,
    grow(width, height, left, top) {
      const bigger = canvasOf(width, height);
      ctxOf(bigger).drawImage(raw, left, top);
      raw = bigger;
      origin = { x: origin.x + left, y: origin.y + top };
      box = { x0: box.x0 + left, y0: box.y0 + top, x1: box.x1 + left, y1: box.y1 + top };
    },
  };
}
