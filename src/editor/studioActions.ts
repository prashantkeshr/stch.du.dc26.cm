// Combine pictures, Photoshop files, batch export and replaying actions.
import { strToU8, zip, type Zippable } from 'fflate';
import { exportImage, renderCanvas, target, download } from '../export/exporter';
import { applyAction, type Action } from '../model/actions';
import { BLENDS, type Blend } from '../model/layers';
import { createObj } from '../model/factory';
import { exposureFuse, focusStack, panorama } from '../model/merge';
import { readPsd, writePsd, type PsdLayer } from '../model/psd';
import type { Pixels } from '../model/retouch';
import { selectionBounds, boundsOf } from '../model/tree';
import * as cmd from '../store/commands';
import { useEditor } from '../store/editor';
import { storeImage } from '../storage/assets';
import { toast } from '../ui/controls';
import { readPixels, toBlob } from './retouchLayers';

const state = () => useEditor.getState();

/** Stores pictures and places them in one undo step. */
async function place(made: { pixels: Pixels; name: string; x: number; y: number; width: number; height: number; opacity?: number; visible?: boolean; blend?: PsdLayer['blend'] }[]) {
  const doc = state().doc;
  const metas = await Promise.all(made.map(async (m) => storeImage(await toBlob(m.pixels), m.name)));
  if (state().doc !== doc) return toast('The drawing changed, so nothing was added.');
  const objects = made.map((m, i) => createObj('image', {
    name: m.name, x: m.x, y: m.y, width: m.width, height: m.height, assetId: metas[i].id,
    opacity: m.opacity ?? 1, visible: m.visible ?? true, ...(m.blend && m.blend !== 'normal' ? { blend: m.blend } : {}),
  }));
  state().commitDoc((d) => ({ ...d, assets: { ...d.assets, ...Object.fromEntries(metas.map((m) => [m.id, m])) } }));
  state().commit((p) => objects.reduce((page, o) => cmd.addObj(page, o), p));
  state().select(objects.map((o) => o.id));
}

export type Combine = 'panorama' | 'focus' | 'hdr';
export async function combinePictures(how: Combine) {
  const page = state().page();
  const chosen = state().selection.map((id) => page.objects[id]).filter((o) => o?.type === 'image' && o.assetId).sort((a, b) => a.x - b.x);
  if (chosen.length < 2) return toast('Select two or more pictures first.');
  toast('Combining the pictures…');
  let list = await Promise.all(chosen.map((o) => readPixels(o.assetId!)));
  // Large originals are brought down so the browser stays responsive.
  const limit = 1600, biggest = Math.max(...list.map((p) => Math.max(p.width, p.height)));
  if (biggest > limit) list = list.map((p) => resize(p, Math.round((p.width * limit) / biggest), Math.round((p.height * limit) / biggest)));
  if (how !== 'panorama') list = list.map((p) => resize(p, list[0].width, list[0].height));
  await new Promise((r) => setTimeout(r, 30));
  const out = how === 'panorama' ? panorama(list) : how === 'focus' ? focusStack(list) : exposureFuse(list);
  const box = selectionBounds(page, chosen.map((o) => o.id))!;
  const k = chosen[0].width / list[0].width;
  await place([{ pixels: out, name: how === 'panorama' ? 'Panorama' : how === 'focus' ? 'Focus stack' : 'HDR', x: box.x, y: box.y + box.height + 30, width: out.width * k, height: out.height * k }]);
}

function resize(p: Pixels, width: number, height: number): Pixels {
  if (p.width === width && p.height === height) return p;
  const from = document.createElement('canvas');
  from.width = p.width;
  from.height = p.height;
  from.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(p.data), p.width, p.height), 0, 0);
  const to = document.createElement('canvas');
  to.width = width;
  to.height = height;
  const ctx = to.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(from, 0, 0, width, height);
  return ctx.getImageData(0, 0, width, height);
}

export async function importPsd(file: File) {
  if (file.size > 100 * 1024 * 1024) throw new Error('This PSD is too large to open here.');
  const psd = readPsd(new Uint8Array(await file.arrayBuffer()));
  if (!psd.layers.length) throw new Error('This PSD has no layers to open. Save it from Photoshop with layers.');
  const { view, size } = state();
  const left = view.x + size.width / view.zoom / 2 - psd.width / 2, top = view.y + size.height / view.zoom / 2 - psd.height / 2;
  await place(psd.layers.map((l) => ({ pixels: l.pixels, name: l.name, x: left + l.x, y: top + l.y, width: l.pixels.width, height: l.pixels.height, opacity: l.opacity, visible: l.visible, blend: l.blend })));
  toast(`Opened ${psd.layers.length} layers.`);
}

/** Every object on the page becomes one layer of pixels. */
export async function exportPsd() {
  const page = state().page();
  const roots = page.order.filter((id) => page.objects[id]?.visible);
  const all = selectionBounds(page, roots);
  if (!all) return toast('There is nothing to export yet.');
  const scale = Math.min(1, 4000 / Math.max(all.width + 80, all.height + 80));
  const width = Math.ceil((all.width + 80) * scale), height = Math.ceil((all.height + 80) * scale);
  const layers: PsdLayer[] = [];
  for (const id of roots) {
    const o = page.objects[id], b = boundsOf(page, id);
    const box = { x: b.x - 40, y: b.y - 40, width: b.width + 80, height: b.height + 80 };
    // Opacity and blend go on the layer itself, so they are left out of its pixels.
    const bare = { ...page, objects: { ...page.objects, [id]: { ...o, opacity: 1, blend: undefined } } };
    const c = await renderCanvas({ page: bare, ids: [id], box, name: o.name }, scale, null);
    const x = Math.max(0, Math.round((box.x - all.x + 40) * scale)), y = Math.max(0, Math.round((box.y - all.y + 40) * scale));
    layers.push({ name: o.name, x, y, opacity: o.opacity, visible: true, blend: (BLENDS as readonly string[]).includes(o.blend ?? '') ? (o.blend as Blend) : 'normal', pixels: c.getContext('2d')!.getImageData(0, 0, c.width, c.height) });
  }
  const flat = await renderCanvas({ page, ids: roots, box: { x: all.x - 40, y: all.y - 40, width: all.width + 80, height: all.height + 80 }, name: page.name }, scale, page.background ?? '#ffffff');
  const whole = flat.getContext('2d')!.getImageData(0, 0, flat.width, flat.height);
  const merged = resize(whole, width, height);
  download(new Blob([writePsd(width, height, layers, merged)], { type: 'image/vnd.adobe.photoshop' }), `${state().doc.name || 'drawing'}.psd`);
}

/** Each frame, or else each selected object, as its own PNG in one ZIP. */
export async function batchExport() {
  const page = state().page();
  const picked = state().selection.length ? state().selection : page.order.filter((id) => page.objects[id].type === 'frame');
  const ids = picked.length ? picked : page.order;
  if (!ids.length) return toast('There is nothing to export yet.');
  const files: Zippable = {}, used = new Set<string>();
  for (const id of ids.slice(0, 100)) {
    const o = page.objects[id];
    const t = target(page, o.type === 'frame' ? `frame:${id}` : 'selection', [id]);
    if (!t) continue;
    const blob = await exportImage(t, { format: 'png', scale: 2, transparent: o.type !== 'frame' });
    const base = o.name.replace(/[^\w\- ]+/g, '').trim() || 'item';
    let name = base;
    for (let n = 2; used.has(name); n++) name = `${base} ${n}`;
    used.add(name);
    files[`${name}.png`] = [new Uint8Array(await blob.arrayBuffer()), { level: 0 }];
  }
  if (!Object.keys(files).length) files['empty.txt'] = strToU8('Nothing to export');
  const bytes = await new Promise<Uint8Array>((res, rej) => zip(files, (e, d) => (e ? rej(e) : res(d))));
  download(new Blob([bytes as BlobPart], { type: 'application/zip' }), `${state().doc.name || 'drawing'}-pictures.zip`);
  toast(`Exported ${used.size} pictures.`);
}

export function playAction(a: Action) {
  const ids = state().selection;
  if (!ids.length) return toast('Select what the action should change.');
  state().commit((p) => cmd.patch(p, ids, (o) => applyAction(o, a)));
}
