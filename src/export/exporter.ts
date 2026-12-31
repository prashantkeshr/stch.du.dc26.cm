import { tellDiya } from '../connect/diya';
import { boundsOf, selectionBounds, topLevel, withDescendants } from '../model/tree';
import { slides } from '../model/slides';
import type { Box, Doc, Obj, Page } from '../model/types';
import { toHtml } from './html';
import { fitOnPaper, type Paper } from './paper';
import { drawPaper, drawObj } from '../render/renderer';
import { measurer } from '../render/text';
import { blobToDataUrl, getImage, loadImage } from '../storage/assets';
import { db } from '../storage/db';
import { fontFaceCss } from '../storage/fonts';
import { useEditor } from '../store/editor';
import { pdfText, textLines } from './pdfText';
import { toSvg } from './svg';

export type Scope = 'page' | 'selection' | `frame:${string}`;
export type Format = 'png' | 'jpeg' | 'webp' | 'svg' | 'pdf';

export interface Target { page: Page; ids: string[]; box: Box; name: string }

export function target(page: Page, scope: Scope, selection: string[]): Target | null {
  if (scope.startsWith('frame:')) {
    const id = scope.slice(6);
    const f = page.objects[id];
    return f ? { page, ids: [id], box: boundsOf(page, id), name: f.name } : null;
  }
  const ids = scope === 'selection' ? topLevel(page, selection) : page.order.filter((i) => page.objects[i]?.visible);
  const b = selectionBounds(page, ids);
  if (!b) return null;
  const pad = scope === 'page' ? 24 : 2;
  return { page, ids, name: page.name, box: { x: b.x - pad, y: b.y - pad, width: b.width + pad * 2, height: b.height + pad * 2 } };
}

const assetIds = (t: Target) =>
  [...new Set(withDescendants(t.page, t.ids).map((o) => o.assetId).filter((a): a is string => !!a))];

/** Largest safe canvas in current browsers. */
export const clampScale = (box: Box, scale: number) =>
  Math.min(scale, 16000 / Math.max(box.width, box.height), Math.sqrt(64e6 / (box.width * box.height)));

export async function renderCanvas(t: Target, scale: number, background: string | null): Promise<HTMLCanvasElement> {
  await Promise.all(assetIds(t).map(loadImage));
  await document.fonts.ready;
  const k = clampScale(t.box, scale);
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(t.box.width * k));
  canvas.height = Math.max(1, Math.round(t.box.height * k));
  const ctx = canvas.getContext('2d')!;
  if (background) { ctx.fillStyle = background; ctx.fillRect(0, 0, canvas.width, canvas.height); }
  ctx.setTransform(k, 0, 0, k, -t.box.x * k, -t.box.y * k);
  if (background) drawPaper(ctx, t.page, t.box);
  for (const id of t.ids) drawObj(ctx, t.page, id, { image: getImage });
  return canvas;
}

const toBlob = (c: HTMLCanvasElement, type: string, quality?: number) =>
  new Promise<Blob>((resolve, reject) =>
    c.toBlob((b) => (b ? resolve(b) : reject(new Error('The browser could not create that image. Try a smaller scale.'))), type, quality));

export async function exportSvg(t: Target, background: string | null): Promise<Blob> {
  const images: Record<string, string> = {};
  for (const id of assetIds(t)) {
    const row = await db.assets.get(id);
    if (row) images[id] = await blobToDataUrl(row.blob);
  }
  await document.fonts.ready;
  const fontCss = await fontFaceCss(useEditor.getState().doc);
  return new Blob([toSvg(t.page, { box: t.box, ids: t.ids, background, images, fontCss, measure: measurer })], { type: 'image/svg+xml' });
}

export interface Options { format: Format; scale: number; transparent: boolean; paper?: Paper }

/** One PDF page per target: a high-resolution picture with the words laid invisibly on top. */
export async function exportPdf(targets: Target[], scale: number, transparent: boolean, paper?: Paper): Promise<Blob> {
  const { PDFDocument, StandardFonts } = await import('pdf-lib');
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  for (const t of targets) {
    const canvas = await renderCanvas(t, scale, transparent ? null : t.page.background ?? '#ffffff');
    const png = await pdf.embedPng(new Uint8Array(await (await toBlob(canvas, 'image/png')).arrayBuffer()));
    let out, k, left, top;
    if (paper) {
      const at = fitOnPaper(t.box, paper, 36);
      out = pdf.addPage(at.page);
      out.drawImage(png, { x: at.x, y: at.y, width: at.w, height: at.h });
      [k, left, top] = [at.w / t.box.width, at.x, at.y + at.h];
    } else {
      // CSS px -> PDF points
      const w = t.box.width * 0.75, h = t.box.height * 0.75;
      out = pdf.addPage([w, h]);
      out.drawImage(png, { x: 0, y: 0, width: w, height: h });
      [k, left, top] = [0.75, 0, h];
    }
    pdfText(out, font, textLines(t.page, t.ids, measurer), (x, y) => [left + (x - t.box.x) * k, top - (y - t.box.y) * k], k);
  }
  return new Blob([(await pdf.save()) as BlobPart], { type: 'application/pdf' });
}

export async function exportImage(t: Target, opt: Options): Promise<Blob> {
  const solid = t.page.background ?? '#ffffff';
  const background = opt.transparent && opt.format !== 'jpeg' ? null : solid;
  if (opt.format === 'svg') return exportSvg(t, background);
  if (opt.format === 'pdf') return exportPdf([t], opt.scale, opt.transparent, opt.paper);
  return toBlob(await renderCanvas(t, opt.scale, background), `image/${opt.format}`, 0.92);
}

export function pdfTargets(doc: Doc, mode: 'pages' | 'frames', page: Page): Target[] {
  const list = mode === 'pages'
    ? doc.pages.map((p) => target(p, 'page', []))
    : page.order.filter((i) => page.objects[i]?.type === 'frame').map((i) => target(page, `frame:${i}`, []));
  return list.filter((t): t is Target => !!t);
}

/** The page's pictures as data addresses, for formats that carry them inside the file. */
export async function pageImages(page: Page): Promise<Record<string, string>> {
  const images: Record<string, string> = {};
  for (const id of assetIds({ page, ids: page.order, box: { x: 0, y: 0, width: 0, height: 0 }, name: '' })) {
    const row = await db.assets.get(id);
    if (row) images[id] = await blobToDataUrl(row.blob);
  }
  return images;
}

/** Every frame on the page as one self-contained web page. */
export async function exportHtml(page: Page): Promise<Blob> {
  const images = await pageImages(page);
  await document.fonts.ready;
  const svg = (o: Obj) => toSvg({ ...page, objects: { ...page.objects, [o.id]: { ...o, rotation: 0, opacity: 1, parentId: null } } },
    { box: { x: o.x, y: o.y, width: Math.max(1, o.width), height: Math.max(1, o.height) }, ids: [o.id], background: null, images, measure: measurer });
  return new Blob([toHtml(page, slides(page), svg)], { type: 'text/html' });
}

export function download(blob: Blob, filename: string) {
  tellDiya(blob, filename);
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename.replace(/[\\/:*?"<>|]+/g, '-');
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}
