// Painting on a paint layer: an ordinary picture object whose pixels the brush changes. Each stroke makes a
// new picture, so undo, saving, sharing and export need nothing of their own.
import { createObj, uid } from '../model/factory';
import { paintSize, smudgeRegion, blendRegion, stamps, toPixel } from '../model/paint';
import type { Doc, Obj, Page, Point } from '../model/types';
import { cacheImage, dropImage, loadImage, getImage, refreshImages } from '../storage/assets';
import { db } from '../storage/db';
import * as cmd from '../store/commands';
import { useEditor } from '../store/editor';
import { fail, toast } from '../ui/controls';
import type { Drag, Ptr } from './interaction';

const s = () => useEditor.getState();
export const isPaint = (o: Obj | undefined) => !!o && o.type === 'image' && o.meta?.paint === true;

const canvasOf = (width: number, height: number) => Object.assign(document.createElement('canvas'), { width, height });

const inside = (o: Obj, p: Point) => {
  const q = toPixel({ ...o, crop: undefined }, { width: 1, height: 1 }, p);
  return q.x >= 0 && q.x <= 1 && q.y >= 0 && q.y <= 1;
};

/** The chosen paint layer under the pointer, otherwise the topmost one there that can be painted. */
function target(page: Page, at: Point): Obj | undefined {
  const ok = (o: Obj | undefined) => isPaint(o) && o!.visible && !o!.locked && inside(o!, at);
  const chosen = s().selection.map((id) => page.objects[id]).find(ok);
  return chosen ?? [...page.order].reverse().map((id) => page.objects[id]).find(ok);
}

/** An empty layer over what is on screen. */
function blankLayer(): Obj {
  const { view, size } = s();
  const width = size.width / view.zoom, height = size.height / view.zoom;
  const count = Object.values(s().page().objects).filter(isPaint).length;
  return createObj('image', { name: `Paint ${count + 1}`, x: view.x, y: view.y, width, height, fill: null, stroke: null, meta: { paint: true } });
}

function withPicture(d: Doc, layer: Obj, assetId: string, width: number, height: number): Doc {
  const page = d.pages.find((p) => p.id === d.activePageId)!;
  const next = page.objects[layer.id] ? cmd.patch(page, [layer.id], () => ({ assetId })) : cmd.addObj(page, { ...layer, assetId });
  const pages = d.pages.map((p) => (p.id === d.activePageId ? next : p));
  const assets = { ...d.assets, [assetId]: { id: assetId, name: 'Paint', mime: 'image/png', width, height } };
  const old = layer.assetId;
  // The replaced picture leaves the project's list; undo brings the whole earlier document back.
  if (old && !pages.some((p) => Object.values(p.objects).some((o) => o.assetId === old))) delete assets[old];
  return { ...d, updatedAt: Date.now(), assets, pages };
}

export function paintDrag(start: Ptr): Drag | null {
  if (s().prefs.paintNew) s().setPrefs({ paintNew: false });
  const found = s().prefs.paintNew ? undefined : target(s().page(), start.world);
  const mode = start.erase ? 'erase' : s().prefs.paintMode ?? 'brush';
  if (!found && mode !== 'brush') { toast('There is no paint here yet. Paint with the brush first.'); return null; }
  const layer = found ?? blankLayer();
  let source: CanvasImageSource | null = null;
  if (found) {
    source = getImage(found.assetId!);
    if (!source) { void loadImage(found.assetId!); toast('The layer is still loading. Try again.'); return null; }
  }
  const natural = found ? s().doc.assets[found.assetId!] : paintSize(layer.width, layer.height);
  const size = { width: natural.width, height: natural.height };

  const live = canvasOf(size.width, size.height);
  const ctx = live.getContext('2d', { willReadFrequently: mode === 'smudge' || mode === 'blend' })!;
  if (source) ctx.drawImage(source, 0, 0, size.width, size.height);
  // Brush and eraser collect a stroke apart from the layer, so its strength is even where touches overlap.
  const base = canvasOf(size.width, size.height);
  base.getContext('2d')!.drawImage(live, 0, 0);
  const stroke = canvasOf(size.width, size.height);
  const pen = stroke.getContext('2d')!;

  const id = `paint-${uid()}`;
  cacheImage(id, live);
  const unit = Math.abs(toPixel(layer, size, { x: layer.x + 1, y: layer.y }).x - toPixel(layer, size, layer).x) || 1;
  const radius = (p: Ptr) => Math.max(0.5, ((s().prefs.paintSize ?? 24) / 2) * unit * (p.stylus ? 0.3 + 1.4 * p.pressure : 1));
  const strength = (s().prefs.paintStrength ?? 100) / 100;
  const hardness = Math.min(0.98, (s().prefs.paintHardness ?? 60) / 100);
  const color = mode === 'erase' ? '#000000' : s().pen.color;

  const touch = (at: Point, r: number, moved: Point) => {
    if (mode === 'brush' || mode === 'erase') {
      const g = pen.createRadialGradient(at.x, at.y, r * hardness, at.x, at.y, r);
      g.addColorStop(0, color);
      g.addColorStop(1, `${color}00`);
      pen.fillStyle = g;
      pen.beginPath();
      pen.arc(at.x, at.y, r, 0, Math.PI * 2);
      pen.fill();
      return;
    }
    // Smudge and blend read and write only the patch under the brush.
    const pad = Math.ceil(r + Math.max(Math.abs(moved.x), Math.abs(moved.y))) + 2;
    const x = Math.max(0, Math.floor(at.x - pad)), y = Math.max(0, Math.floor(at.y - pad));
    const w = Math.min(size.width, Math.ceil(at.x + pad)) - x, h = Math.min(size.height, Math.ceil(at.y + pad)) - y;
    if (w < 1 || h < 1) return;
    const patch = ctx.getImageData(x, y, w, h);
    if (mode === 'smudge') smudgeRegion(patch, at.x - x, at.y - y, r, moved.x, moved.y, strength);
    else blendRegion(patch, at.x - x, at.y - y, r, strength);
    ctx.putImageData(patch, x, y);
  };
  const compose = () => {
    if (mode !== 'brush' && mode !== 'erase') return;
    ctx.save();
    ctx.globalCompositeOperation = 'source-over';
    ctx.clearRect(0, 0, size.width, size.height);
    ctx.drawImage(base, 0, 0);
    ctx.globalAlpha = strength;
    if (mode === 'erase') ctx.globalCompositeOperation = 'destination-out';
    ctx.drawImage(stroke, 0, 0);
    ctx.restore();
  };

  let last = toPixel(layer, size, start.world), rest = 0;
  if (mode === 'brush' || mode === 'erase') touch(last, radius(start), { x: 0, y: 0 });
  compose();
  s().begin();
  s().preview((page) => (page.objects[layer.id] ? cmd.patch(page, [layer.id], () => ({ assetId: id })) : cmd.addObj(page, { ...layer, assetId: id })));

  const move = (p: Ptr) => {
    const to = toPixel(layer, size, p.world), r = radius(p);
    const spacing = Math.max(1, r * (mode === 'smudge' || mode === 'blend' ? 0.35 : 0.2));
    const next = stamps(last, to, spacing, rest);
    let from = last;
    for (const at of next.points) { touch(at, r, { x: at.x - from.x, y: at.y - from.y }); from = at; }
    // Smudge measures each step from the touch before, so it only advances when one is made.
    if (mode === 'brush' || mode === 'erase' || next.points.length) { last = next.points.length && mode !== 'brush' && mode !== 'erase' ? from : to; rest = mode === 'brush' || mode === 'erase' ? next.rest : 0; }
    compose();
    refreshImages();
  };

  return {
    move,
    up: (p) => {
      move(p);
      s().cancel();
      s().commitDoc((d) => withPicture(d, layer, id, size.width, size.height));
      s().select([layer.id]);
      live.toBlob((blob) => {
        if (!blob) return fail(new Error('The browser could not keep that stroke.'));
        db.assets.put({ id, blob }).then(() => {
          // Let the full-size working copies go; undo reloads them from storage.
          if (found && found.assetId!.startsWith('paint-')) dropImage(found.assetId!);
        }).catch(fail);
      }, 'image/png');
    },
  };
}
