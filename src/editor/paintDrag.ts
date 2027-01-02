// Painting on a paint layer: an ordinary picture object whose pixels the brush changes. Each stroke makes a
// new picture, so undo, saving, sharing and export need nothing of their own.
import { savedTips } from '../model/brushes';
import { createObj, uid } from '../model/factory';
import { boundsOf } from '../model/tree';
import { blendRegion, grow, MAX_GROWN, padsFor, paintSize, smudgeRegion, stamps, toPixel } from '../model/paint';
import { BRUSHES, type Brush } from '../model/stroke';
import type { Doc, Obj, Page, Point } from '../model/types';
import { drawObj, drawPage } from '../render/renderer';
import { cacheImage, dropImage, getImage, loadImage, refreshImages } from '../storage/assets';
import { db } from '../storage/db';
import * as cmd from '../store/commands';
import { useEditor } from '../store/editor';
import { fail, toast } from '../ui/controls';
import type { Drag, Ptr } from './interaction';

const s = () => useEditor.getState();
export const isPaint = (o: Obj | undefined) => !!o && o.type === 'image' && o.meta?.paint === true;
/** The picture kept of a layer before parts of it were hidden. */
const hiddenOf = (o: Obj) => (typeof o.meta?.hidden === 'string' ? o.meta.hidden : undefined);

const canvasOf = (width: number, height: number) => Object.assign(document.createElement('canvas'), { width, height });
const copyOf = (source: CanvasImageSource | null, width: number, height: number) => {
  const c = canvasOf(width, height);
  if (source) c.getContext('2d')!.drawImage(source, 0, 0, width, height);
  return c;
};

const inside = (o: Obj, p: Point) => {
  const q = toPixel({ ...o, crop: undefined }, { width: 1, height: 1 }, p);
  return q.x >= 0 && q.x <= 1 && q.y >= 0 && q.y <= 1;
};
const usable = (o: Obj | undefined) => isPaint(o) && o!.visible && !o!.locked;

/** The chosen paint layer, which grows to meet the brush if it can; else the topmost one under the pointer. */
function target(page: Page, at: Point, mayGrow: boolean): Obj | undefined {
  const chosen = s().selection.map((id) => page.objects[id]).find(usable);
  if (chosen) {
    if (inside(chosen, at)) return chosen;
    const meta = s().doc.assets[chosen.assetId!];
    if (mayGrow && !chosen.crop && meta) {
      const q = toPixel(chosen, meta, at);
      if (padsFor(meta, { x: q.x, y: q.y, width: 1, height: 1 })) return chosen;
    }
  }
  return [...page.order].reverse().map((id) => page.objects[id]).find((o) => usable(o) && inside(o, at));
}

/** An empty layer over what is on screen. */
function blankLayer(): Obj {
  const { view, size } = s();
  const width = size.width / view.zoom, height = size.height / view.zoom;
  const count = Object.values(s().page().objects).filter(isPaint).length;
  return createObj('image', { name: `Paint ${count + 1}`, x: view.x, y: view.y, width, height, fill: null, stroke: null, meta: { paint: true } });
}

/** Puts new pictures into a layer and takes the ones nothing uses any more out of the project's list. */
function withPictures(d: Doc, layer: Obj, size: { width: number; height: number }, gone: (string | undefined)[]): Doc {
  const page = d.pages.find((p) => p.id === d.activePageId)!;
  const next = page.objects[layer.id] ? cmd.patch(page, [layer.id], () => layer) : cmd.addObj(page, layer);
  const pages = d.pages.map((p) => (p.id === d.activePageId ? next : p));
  const assets = { ...d.assets };
  for (const id of [layer.assetId, hiddenOf(layer)]) if (id && !assets[id]) assets[id] = { id, name: 'Paint', mime: 'image/png', ...size };
  const used = new Set(pages.flatMap((p) => Object.values(p.objects).flatMap((o) => [o.assetId, hiddenOf(o)])));
  for (const id of gone) if (id && !used.has(id)) delete assets[id];
  return { ...d, updatedAt: Date.now(), assets, pages };
}

function store(id: string, canvas: HTMLCanvasElement, replaced?: string) {
  canvas.toBlob((blob) => {
    if (!blob) return fail(new Error('The browser could not keep that stroke.'));
    // The full-size working copy of the picture before is let go; undo reloads it from storage.
    db.assets.put({ id, blob }).then(() => { if (replaced?.startsWith('paint-')) dropImage(replaced); }).catch(fail);
  }, 'image/png');
}

/** The colour showing at a point on the board. */
function colourAt(page: Page, at: Point): string {
  const ctx = canvasOf(1, 1).getContext('2d', { willReadFrequently: true })!;
  ctx.fillStyle = (page as { background?: string }).background ?? '#ffffff';
  ctx.fillRect(0, 0, 1, 1);
  ctx.translate(-at.x, -at.y);
  drawPage(ctx, page, { image: getImage, clip: { x: at.x, y: at.y, width: 1, height: 1 } });
  const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
  return `#${[r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

function tinted(name: string, color: string): HTMLCanvasElement | null {
  const tip = savedTips().find((t) => t.name === name)?.stamp;
  if (!tip) return null;
  const c = canvasOf(tip.width, tip.height), ctx = c.getContext('2d')!, img = ctx.createImageData(tip.width, tip.height);
  const rgb = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16));
  tip.alpha.forEach((a, i) => img.data.set([...rgb, a], i * 4));
  ctx.putImageData(img, 0, 0);
  return c;
}

export function paintDrag(start: Ptr): Drag | null {
  if (start.alt) {
    const pick = (p: Ptr) => s().setPen({ color: colourAt(s().page(), p.world) });
    pick(start);
    return { cursor: 'crosshair', move: pick, up: () => {} };
  }
  const prefs = s().prefs;
  const mode = start.erase ? 'erase' : prefs.paintMode ?? 'brush';
  const fresh = !!prefs.paintNew;
  if (fresh) s().setPrefs({ paintNew: false });
  const found = fresh ? undefined : target(s().page(), start.world, mode === 'brush');
  if (!found && mode !== 'brush') { toast('There is no paint here yet. Paint with the brush first.'); return null; }
  let layer = found ?? blankLayer();
  if (mode === 'reveal' && !hiddenOf(layer)) { toast('Nothing on this layer is hidden.'); return null; }

  const natural = found ? s().doc.assets[found.assetId!] : paintSize(layer.width, layer.height);
  let size = { width: natural.width, height: natural.height };
  const load = (assetId: string) => {
    const img = getImage(assetId);
    if (!img) { void loadImage(assetId); toast('The layer is still loading. Try again.'); }
    return img;
  };
  let picture: CanvasImageSource | null = null, behind: CanvasImageSource | null = null;
  if (found && !(picture = load(found.assetId!))) return null;
  const hadHidden = hiddenOf(layer);
  if (hadHidden && !(behind = load(hadHidden))) return null;

  const smear = mode === 'smudge' || mode === 'blend';
  const read = { willReadFrequently: smear };
  let live = copyOf(picture, size.width, size.height);
  let base = copyOf(live, size.width, size.height);
  // Kept as the layer was before anything was hidden; painting and erasing change it too.
  let whole = hadHidden ? copyOf(behind, size.width, size.height) : mode === 'hide' ? copyOf(live, size.width, size.height) : null;
  const wholeBefore = whole ? copyOf(whole, size.width, size.height) : null;
  let wholeStart = wholeBefore;
  let stroke = canvasOf(size.width, size.height);

  const id = `paint-${uid()}`;
  const keepsWhole = whole && (mode === 'brush' || mode === 'erase' || (mode === 'hide' && !hadHidden));
  const wholeId = keepsWhole ? `paint-${uid()}` : hadHidden;
  cacheImage(id, live);
  if (keepsWhole) cacheImage(wholeId!, whole!);

  const unit = Math.hypot(...(() => { const a = toPixel(layer, size, layer), b = toPixel(layer, size, { x: layer.x + 1, y: layer.y }); return [b.x - a.x, b.y - a.y] as [number, number]; })()) || 1;
  const width = prefs.paintSize ?? 24;
  const radius = (p: Ptr) => Math.max(0.5, (width / 2) * unit * (p.stylus ? 0.3 + 1.4 * p.pressure : 1));
  const strength = (prefs.paintStrength ?? 100) / 100;
  const hardness = Math.min(0.98, (prefs.paintHardness ?? 60) / 100);
  const pressed = (p: Ptr) => (prefs.paintPressure && p.stylus ? Math.min(1, Math.max(0.05, p.pressure * 1.6)) : 1);
  const color = mode === 'brush' ? s().pen.color : '#000000';

  const kind = smear ? 'round' : prefs.paintBrush ?? 'round';
  const shaped = BRUSHES.some(([b]) => b === kind) ? (kind as Brush) : null;
  const tip = kind.startsWith('tip:') ? tinted(kind.slice(4), color) : null;
  const trail: { x: number; y: number; p: number }[] = [];
  let force = 0;

  const ctxOf = (c: HTMLCanvasElement) => c.getContext('2d', read) as CanvasRenderingContext2D;
  const dabRound = (at: Point, r: number, alpha: number) => {
    const pen = stroke.getContext('2d')!;
    pen.globalAlpha = alpha;
    // Showing again is solid as far as hiding reached, with its soft edge outside that, so no rim is left.
    const core = mode === 'reveal' ? r : r * hardness, edge = mode === 'reveal' ? r * 1.3 : r;
    const g = pen.createRadialGradient(at.x, at.y, core, at.x, at.y, edge);
    g.addColorStop(0, color);
    g.addColorStop(1, `${color}00`);
    pen.fillStyle = g;
    pen.beginPath();
    pen.arc(at.x, at.y, edge, 0, Math.PI * 2);
    pen.fill();
  };
  const dabTip = (at: Point, r: number, alpha: number) => {
    const pen = stroke.getContext('2d')!, k = (r * 2) / Math.max(tip!.width, tip!.height);
    pen.globalAlpha = alpha;
    pen.drawImage(tip!, at.x - (tip!.width * k) / 2, at.y - (tip!.height * k) / 2, tip!.width * k, tip!.height * k);
  };
  const smearAt = (at: Point, r: number, moved: Point) => {
    // Smudge and blend read and write only the patch under the brush.
    const ctx = ctxOf(live);
    const pad = Math.ceil(r + Math.max(Math.abs(moved.x), Math.abs(moved.y))) + 2;
    const x = Math.max(0, Math.floor(at.x - pad)), y = Math.max(0, Math.floor(at.y - pad));
    const w = Math.min(size.width, Math.ceil(at.x + pad)) - x, h = Math.min(size.height, Math.ceil(at.y + pad)) - y;
    if (w < 1 || h < 1) return;
    const patch = ctx.getImageData(x, y, w, h);
    const solid = prefs.paintLock ? patch.data.slice() : null;
    if (mode === 'smudge') smudgeRegion(patch, at.x - x, at.y - y, r, moved.x, moved.y, strength);
    else blendRegion(patch, at.x - x, at.y - y, r, strength);
    if (solid) for (let i = 3; i < solid.length; i += 4) patch.data[i] = solid[i];
    ctx.putImageData(patch, x, y);
  };
  /** The pencil brushes are drawn by the same code as pencil strokes, over the whole stroke so far. */
  const drawShaped = () => {
    const pen = stroke.getContext('2d')!;
    pen.setTransform(1, 0, 0, 1, 0, 0);
    pen.clearRect(0, 0, size.width, size.height);
    const o0 = toPixel(layer, size, { x: 0, y: 0 }), ox = toPixel(layer, size, { x: 1, y: 0 }), oy = toPixel(layer, size, { x: 0, y: 1 });
    pen.setTransform(ox.x - o0.x, ox.y - o0.y, oy.x - o0.x, oy.y - o0.y, o0.x, o0.y);
    const xs = trail.map((p) => p.x), ys = trail.map((p) => p.y);
    const x = Math.min(...xs), y = Math.min(...ys), w = Math.max(1, Math.max(...xs) - x), h = Math.max(1, Math.max(...ys) - y);
    const line = createObj('path', {
      x, y, width: w, height: h, stroke: { color, width, dash: 'solid' }, brush: shaped!,
      points: trail.map((p) => [(p.x - x) / w, (p.y - y) / h, p.p]),
      ...(s().pen.nib && (shaped === 'pen' || shaped === 'calligraphy') ? { meta: { nib: s().pen.nib } } : {}),
    });
    drawObj(pen, { objects: { [line.id]: line }, order: [line.id] } as unknown as Page, line.id, { image: () => null });
    pen.setTransform(1, 0, 0, 1, 0, 0);
  };

  const put = (into: HTMLCanvasElement, from: HTMLCanvasElement, op: GlobalCompositeOperation, alpha: number) => {
    const ctx = ctxOf(into);
    ctx.save();
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.clearRect(0, 0, size.width, size.height);
    ctx.drawImage(from, 0, 0);
    ctx.globalAlpha = alpha;
    ctx.globalCompositeOperation = op;
    ctx.drawImage(stroke, 0, 0);
    ctx.restore();
  };
  const compose = () => {
    if (smear) return;
    const alpha = strength * (shaped && trail.length ? force / trail.length : 1);
    if (mode === 'reveal') {
      // Only the part of the whole picture under the stroke comes back.
      const part = copyOf(whole, size.width, size.height), ctx = part.getContext('2d')!;
      ctx.globalCompositeOperation = 'destination-in';
      ctx.drawImage(stroke, 0, 0);
      // Take that much of the layer away and add the same amount of the whole one, so no edge shows.
      put(live, base, 'destination-out', alpha);
      const out = ctxOf(live);
      out.save();
      out.globalCompositeOperation = 'lighter';
      out.globalAlpha = alpha;
      out.drawImage(part, 0, 0);
      out.restore();
      return;
    }
    const op = mode === 'erase' || mode === 'hide' ? 'destination-out' : prefs.paintLock ? 'source-atop' : 'source-over';
    put(live, base, op, alpha);
    if (keepsWhole && mode !== 'hide') put(whole!, wholeStart!, op, alpha);
  };

  /** Makes room when the brush reaches past the edge. Returns how far everything moved. */
  const roomFor = (at: Point, r: number): Point => {
    if (mode !== 'brush' || layer.crop) return { x: 0, y: 0 };
    const pads = padsFor(size, { x: at.x - r, y: at.y - r, width: r * 2, height: r * 2 });
    if (!pads || !(pads.l || pads.t || pads.r || pads.b)) return { x: 0, y: 0 };
    layer = grow(layer, size, pads);
    size = { width: size.width + pads.l + pads.r, height: size.height + pads.t + pads.b };
    const bigger = (c: HTMLCanvasElement) => { const n = canvasOf(size.width, size.height); ctxOf(n).drawImage(c, pads.l, pads.t); return n; };
    live = bigger(live);
    base = bigger(base);
    stroke = bigger(stroke);
    cacheImage(id, live);
    if (whole) { whole = bigger(whole); wholeStart = bigger(wholeStart!); cacheImage(wholeId!, whole); }
    show();
    return { x: pads.l, y: pads.t };
  };
  const shown = (): Obj => ({ ...layer, assetId: id, ...(wholeId ? { meta: { ...layer.meta, hidden: wholeId } } : {}) });
  const show = () => s().preview((page) => (page.objects[layer.id] ? cmd.patch(page, [layer.id], () => shown()) : cmd.addObj(page, shown())));

  s().begin();
  show();
  let last = toPixel(layer, size, start.world), rest = 0;

  const note = (p: Ptr) => { trail.push({ ...p.world, p: p.pressure }); force += pressed(p); };
  const first = () => {
    const r = radius(start), moved = roomFor(last, r);
    last = { x: last.x + moved.x, y: last.y + moved.y };
    note(start);
    if (shaped) drawShaped();
    else if (tip) dabTip(last, r, pressed(start));
    else if (!smear) dabRound(last, r, pressed(start));
    compose();
  };
  first();

  const move = (p: Ptr) => {
    const r = radius(p);
    const moved = roomFor(toPixel(layer, size, p.world), r);
    last = { x: last.x + moved.x, y: last.y + moved.y };
    const to = toPixel(layer, size, p.world);
    if (shaped) {
      note(p);
      drawShaped();
      last = to;
    } else {
      const spacing = Math.max(1, r * (smear ? 0.35 : tip ? 0.3 : 0.2));
      const next = stamps(last, to, spacing, rest);
      if (smear) {
        // Smudge measures each step from the touch before, so it only advances when one is made.
        for (const at of next.points) { smearAt(at, r, { x: at.x - last.x, y: at.y - last.y }); last = at; }
      } else {
        for (const at of next.points) (tip ? dabTip : dabRound)(at, r, pressed(p));
        last = to;
        rest = next.rest;
      }
    }
    compose();
    refreshImages();
  };

  return {
    move,
    up: (p) => {
      move(p);
      s().cancel();
      const done = shown();
      s().commitDoc((d) => withPictures(d, done, size, [found?.assetId, hadHidden]));
      s().select([layer.id]);
      store(id, live, found?.assetId);
      if (keepsWhole) store(wholeId!, whole!, hadHidden);
    },
  };
}

/** The paint layer right under this one, if there is one. */
export function paintBelow(page: Page, id: string): Obj | undefined {
  const at = page.order.indexOf(id);
  return at > 0 && isPaint(page.objects[page.order[at - 1]]) ? page.objects[page.order[at - 1]] : undefined;
}

/** Joins the chosen paint layer with the one under it into one picture. */
export async function mergeDown(id: string): Promise<void> {
  const page = s().page(), upper = page.objects[id], lower = paintBelow(page, id);
  if (!isPaint(upper) || !lower) return toast('There is no paint layer right under this one.');
  if (upper.locked || lower.locked) return toast('Unlock both layers first.');
  await Promise.all([loadImage(upper.assetId!), loadImage(lower.assetId!)]);
  const boxes = [boundsOf(s().page(), upper.id), boundsOf(s().page(), lower.id)];
  const x = Math.min(...boxes.map((b) => b.x)), y = Math.min(...boxes.map((b) => b.y));
  const w = Math.max(...boxes.map((b) => b.x + b.width)) - x, h = Math.max(...boxes.map((b) => b.y + b.height)) - y;
  const meta = s().doc.assets[lower.assetId!];
  const k = Math.min(meta.width / lower.width, MAX_GROWN / w, MAX_GROWN / h);
  const out = canvasOf(Math.round(w * k), Math.round(h * k)), ctx = out.getContext('2d')!;
  ctx.scale(k, k);
  ctx.translate(-x, -y);
  // The lower layer's own opacity and blend stay on the result, so they are not drawn in twice.
  const both = { ...s().page(), objects: { ...s().page().objects, [lower.id]: { ...lower, opacity: 1, blend: undefined } } };
  for (const one of [lower.id, upper.id]) drawObj(ctx, both, one, { image: getImage });
  const assetId = `paint-${uid()}`;
  cacheImage(assetId, out);
  const { hidden: _gone, ...kept } = lower.meta ?? {};
  const joined: Obj = { ...lower, assetId, x, y, width: w, height: h, rotation: 0, flipX: undefined, flipY: undefined, crop: undefined, meta: kept };
  s().commitDoc((d) => {
    const without = { ...d, pages: d.pages.map((p) => (p.id === d.activePageId ? cmd.remove(p, [upper.id]) : p)) };
    return withPictures(without, joined, { width: out.width, height: out.height }, [upper.assetId, lower.assetId, hiddenOf(upper), hiddenOf(lower)]);
  });
  s().select([lower.id]);
  store(assetId, out);
}
