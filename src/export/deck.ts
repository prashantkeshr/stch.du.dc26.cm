// Every frame of a page as one PowerPoint file or one animated GIF.
import { slides } from '../model/slides';
import type { Page } from '../model/types';
import { renderCanvas, target } from './exporter';
import { encodeGif } from './gif';
import { pptxBytes, type SlideImage } from './pptx';

const frames = (page: Page) => {
  const ids = slides(page).filter((id) => page.objects[id].type === 'frame');
  if (!ids.length) throw new Error('Add a frame first (F). Each frame becomes one slide.');
  return ids.slice(0, 100);
};

export async function exportPptx(page: Page): Promise<Blob> {
  const list: SlideImage[] = [];
  for (const id of frames(page)) {
    const t = target(page, `frame:${id}`, [])!;
    const canvas = await renderCanvas(t, 2, page.background ?? '#ffffff');
    const png = await new Promise<Blob>((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error('The browser could not draw a slide.'))), 'image/png'));
    list.push({ png: new Uint8Array(await png.arrayBuffer()), width: canvas.width, height: canvas.height, notes: page.objects[id].notes });
  }
  return new Blob([pptxBytes(list) as Uint8Array<ArrayBuffer>], { type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' });
}

export async function exportGif(page: Page, seconds: number): Promise<Blob> {
  const ids = frames(page);
  const first = page.objects[ids[0]];
  // Every picture takes the first frame's shape, no larger than 960 on a side.
  const k = Math.min(1, 960 / Math.max(first.width, first.height));
  const w = Math.max(1, Math.round(first.width * k)), h = Math.max(1, Math.round(first.height * k));
  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const ctx = out.getContext('2d', { willReadFrequently: true })!;
  const pictures: Uint8ClampedArray[] = [];
  for (const id of ids) {
    const o = page.objects[id];
    const drawn = await renderCanvas(target(page, `frame:${id}`, [])!, Math.min(w / o.width, h / o.height), page.background ?? '#ffffff');
    ctx.fillStyle = page.background ?? '#ffffff';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(drawn, (w - drawn.width) / 2, (h - drawn.height) / 2);
    pictures.push(ctx.getImageData(0, 0, w, h).data);
  }
  return new Blob([encodeGif(pictures, w, h, seconds * 1000) as Uint8Array<ArrayBuffer>], { type: 'image/gif' });
}
