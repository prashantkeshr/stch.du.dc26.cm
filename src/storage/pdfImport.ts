// Brings a PDF in as one frame per page, each holding a picture of that page to draw over.
import { createObj } from '../model/factory';
import type { AssetMeta, Obj, Point } from '../model/types';
import { storeImage } from './assets';

export const MAX_PDF_PAGES = 50;
export interface PageImage { assetId: string; width: number; height: number }

export function pageObjects(name: string, pages: PageImage[], at: Point): Obj[] {
  let x = at.x;
  return pages.flatMap((p, i) => {
    const frame = createObj('frame', { name: `${name}, page ${i + 1}`, x, y: at.y, width: p.width, height: p.height, fill: '#ffffff' });
    const picture = createObj('image', { name: `Page ${i + 1}`, x, y: at.y, width: p.width, height: p.height, assetId: p.assetId, parentId: frame.id });
    frame.children = [picture.id];
    x += p.width + 40;
    return [frame, picture];
  });
}

export async function readPdf(file: File, progress: (done: number, total: number) => void): Promise<{ pages: PageImage[]; assets: AssetMeta[]; total: number }> {
  const pdfjs = await import('pdfjs-dist');
  pdfjs.GlobalWorkerOptions.workerSrc = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default;
  const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
  const pdf = await task.promise;
  const pages: PageImage[] = [], assets: AssetMeta[] = [];
  const count = Math.min(pdf.numPages, MAX_PDF_PAGES);
  for (let i = 1; i <= count; i++) {
    const page = await pdf.getPage(i);
    // 96 dpi on the drawing; the picture itself has twice that for sharp zooming.
    const size = page.getViewport({ scale: 96 / 72 });
    const viewport = page.getViewport({ scale: Math.min(192 / 72, 4000 / Math.max(size.width, size.height) * (96 / 72)) });
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(viewport.width);
    canvas.height = Math.ceil(viewport.height);
    await page.render({ canvas, viewport }).promise;
    const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/png'));
    if (!blob) throw new Error(`Page ${i} is too large to import.`);
    const meta = await storeImage(blob, `${file.name} page ${i}`.slice(0, 120));
    assets.push(meta);
    pages.push({ assetId: meta.id, width: Math.round(size.width), height: Math.round(size.height) });
    progress(i, count);
  }
  await task.destroy();
  return { pages, assets, total: pdf.numPages };
}
