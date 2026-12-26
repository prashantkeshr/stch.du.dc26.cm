import { removeBackground } from '../model/image';
import { coverCrop } from '../model/collage';
import * as cmd from '../store/commands';
import { useEditor } from '../store/editor';
import { storeImage } from '../storage/assets';
import { db } from '../storage/db';

/** Stores a copy of the picture without its plain background and points the object at it. Undo restores it. */
export async function cutOutBackground(id: string, tolerance: number): Promise<boolean> {
  const { doc, page } = useEditor.getState();
  const o = page().objects[id];
  const row = o?.assetId ? await db.assets.get(o.assetId) : undefined;
  if (!row) throw new Error('The picture file is missing.');
  const url = URL.createObjectURL(row.blob);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth || 1024;
    canvas.height = img.naturalHeight || 1024;
    const ctx = canvas.getContext('2d')!;
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
    if (!removeBackground(data.data, canvas.width, canvas.height, tolerance)) return false;
    ctx.putImageData(data, 0, 0);
    const blob = await new Promise<Blob>((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error('The browser could not save the result.'))), 'image/png'));
    return replacePicture(id, blob, doc);
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Points the object at a new picture, keeping the old one for undo. False if the drawing moved on meanwhile. */
export async function replacePicture(id: string, blob: Blob, doc = useEditor.getState().doc): Promise<boolean> {
  const o = useEditor.getState().page().objects[id];
  const old = doc.assets[o.assetId!];
  const meta = await storeImage(blob, old.name, { credit: old.credit, source: old.source });
  if (useEditor.getState().doc !== doc) return false;
  useEditor.getState().commitDoc((d) => ({
    ...d, assets: { ...d.assets, [meta.id]: meta },
    pages: d.pages.map((p) => (p.id === d.activePageId ? cmd.patch(p, [id], () => ({ assetId: meta.id })) : p)),
  }));
  return true;
}

/** Puts a chosen file into a picture or a photo slot, covering the box it already has. */
export async function fillWithPicture(id: string, file: File): Promise<void> {
  const doc = useEditor.getState().doc;
  const meta = await storeImage(file, file.name.replace(/\.[^.]+$/, '') || 'Picture');
  if (useEditor.getState().doc !== doc) return;
  useEditor.getState().commitDoc((d) => ({
    ...d, assets: { ...d.assets, [meta.id]: meta },
    pages: d.pages.map((p) => (p.id === d.activePageId ? cmd.patch(p, [id], (o) => {
      const { develop: _old, ...kept } = o.meta ?? {};
      return { type: 'image' as const, assetId: meta.id, fill: null, stroke: null, crop: coverCrop(meta.width, meta.height, o.width, o.height), meta: kept };
    }) : p)),
  }));
}
