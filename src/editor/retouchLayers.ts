// Saving a picture's layers into the project and reading them back.
import { BLENDS, NO_ADJUSTMENT, composite, type Layer } from '../model/layers';
import type { Pixels } from '../model/retouch';
import type { Obj, SavedLayer } from '../model/types';
import * as cmd from '../store/commands';
import { useEditor } from '../store/editor';
import { storeImage } from '../storage/assets';
import { db } from '../storage/db';

export async function readPixels(assetId: string): Promise<Pixels> {
  const row = await db.assets.get(assetId);
  if (!row) throw new Error('The picture file is missing.');
  const url = URL.createObjectURL(row.blob);
  const picture = new Image();
  picture.src = url;
  await picture.decode().finally(() => URL.revokeObjectURL(url));
  const c = document.createElement('canvas');
  c.width = picture.naturalWidth || 1024;
  c.height = picture.naturalHeight || 1024;
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(picture, 0, 0, c.width, c.height);
  return ctx.getImageData(0, 0, c.width, c.height);
}

export function toCanvas(p: Pixels): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = p.width;
  c.height = p.height;
  c.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(p.data), p.width, p.height), 0, 0);
  return c;
}
export const toBlob = (p: Pixels) => new Promise<Blob>((done, no) => toCanvas(p).toBlob((b) => (b ? done(b) : no(new Error('The picture could not be saved.'))), 'image/png'));

/** The saved layers, if the object still shows what they were flattened to. */
export async function loadLayers(o: Obj): Promise<Layer[]> {
  if (o.layers && o.layers.flat === o.assetId)
    return Promise.all(o.layers.list.map(async (s, i) => ({
      id: `l${i}`, name: s.name, visible: s.visible, opacity: s.opacity, blend: BLENDS.includes(s.blend) ? s.blend : 'normal',
      ...(s.style ? { style: s.style } : {}),
      ...(s.filters ? { filters: s.filters } : {}),
      ...(s.folder ? { folder: s.folder, folderOff: s.folderOff, folderOpacity: s.folderOpacity, folderBlend: s.folderBlend } : {}),
      ...(s.adjust ? { adjust: { ...NO_ADJUSTMENT, ...s.adjust } } : { pixels: await readPixels(s.asset!) }),
      ...(s.mask ? { mask: await readPixels(s.mask) } : {}),
    })));
  return [{ id: 'l0', name: 'Picture', visible: true, opacity: 1, blend: 'normal', pixels: await readPixels(o.assetId!) }];
}

/** Puts the flattened picture on the object and, when there is more than a plain picture, keeps the layers. */
export async function saveLayers(id: string, layers: Layer[], width: number, height: number) {
  const doc = useEditor.getState().doc;
  const o = useEditor.getState().page().objects[id];
  const old = doc.assets[o.assetId!];
  const flat: Pixels = { data: new Uint8ClampedArray(width * height * 4), width, height };
  composite(layers, flat);
  const metas = [await storeImage(await toBlob(flat), old.name, { credit: old.credit, source: old.source })];
  const only = layers.length === 1 && layers[0].pixels && !layers[0].mask && !layers[0].style && !layers[0].filters && !layers[0].folder && layers[0].visible && layers[0].opacity === 1 && layers[0].blend === 'normal';
  const list: SavedLayer[] = [];
  if (!only)
    for (const l of layers) {
      const s: SavedLayer = { name: l.name, visible: l.visible, opacity: l.opacity, blend: l.blend };
      if (l.adjust) s.adjust = l.adjust;
      if (l.style) s.style = l.style;
      if (l.filters) s.filters = l.filters;
      if (l.folder) { s.folder = l.folder; s.folderOff = l.folderOff; s.folderOpacity = l.folderOpacity; s.folderBlend = l.folderBlend; }
      for (const [key, pixels] of [['asset', l.pixels], ['mask', l.mask]] as const)
        if (pixels) {
          const meta = await storeImage(await toBlob(pixels), `${old.name} ${l.name}`);
          metas.push(meta);
          s[key] = meta.id;
        }
      list.push(s);
    }
  if (useEditor.getState().doc !== doc) return false;
  useEditor.getState().commitDoc((d) => ({
    ...d, assets: { ...d.assets, ...Object.fromEntries(metas.map((m) => [m.id, m])) },
    pages: d.pages.map((p) => (p.id === d.activePageId ? cmd.patch(p, [id], () => ({ assetId: metas[0].id, layers: only ? undefined : { flat: metas[0].id, list } })) : p)),
  }));
  return true;
}
