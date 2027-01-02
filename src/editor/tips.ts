// Brush tips read from a picture, a Photoshop brush file or a Procreate brush, made small enough to keep.
import { parseAbr, savedTips, shrink, stampFromRgba, TIP_KEY, type Named } from '../model/brushes';
import { procreateShapes } from '../model/procreate';

async function fromPicture(blob: Blob, name: string, light: boolean): Promise<Named> {
  const bitmap = await createImageBitmap(blob);
  const k = Math.min(1, 128 / Math.max(bitmap.width, bitmap.height));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(bitmap.width * k));
  c.height = Math.max(1, Math.round(bitmap.height * k));
  const ctx = c.getContext('2d')!;
  // Procreate draws its shapes white on black, the other way round from a scanned tip.
  if (light) ctx.filter = 'invert(1)';
  ctx.drawImage(bitmap, 0, 0, c.width, c.height);
  return { name, stamp: stampFromRgba(ctx.getImageData(0, 0, c.width, c.height).data, c.width, c.height) };
}

export async function readTips(file: File): Promise<Named[]> {
  const name = file.name.replace(/\.\w+$/, '').slice(0, 30);
  if (file.size > 30_000_000) throw new Error('That file is too big for a brush.');
  if (/\.abr$/i.test(file.name)) return parseAbr(new Uint8Array(await file.arrayBuffer())).map((s, i) => ({ name: `${name} ${i + 1}`, stamp: shrink(s, 128) }));
  if (/\.brush(set)?$/i.test(file.name)) {
    const shapes = procreateShapes(new Uint8Array(await file.arrayBuffer()));
    return Promise.all(shapes.map((s) => fromPicture(new Blob([new Uint8Array(s.png)], { type: 'image/png' }), (s.name || name).slice(0, 30), true)));
  }
  return [await fromPicture(file, name, false)];
}

/** Adds the tips in a file to those kept here. Returns them all; false in `kept` if there was no room. */
export async function addTips(file: File): Promise<{ all: Named[]; added: string; kept: boolean }> {
  const read = await readTips(file);
  const all = [...savedTips(), ...read].slice(-12);
  let kept = true;
  try {
    localStorage.setItem(TIP_KEY, JSON.stringify(all.map((t) => ({ name: t.name, w: t.stamp.width, h: t.stamp.height, a: btoa(Array.from(t.stamp.alpha, (v) => String.fromCharCode(v)).join('')) }))));
  } catch { kept = false; }
  return { all, added: all[all.length - 1].name, kept };
}
