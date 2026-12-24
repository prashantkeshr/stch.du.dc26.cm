import { boundsOf, selectionBounds, topLevel, withDescendants } from '../model/tree';
import type { Box, Doc, Page } from '../model/types';
import { drawObj } from '../render/renderer';
import { measurer } from '../render/text';
import { blobToDataUrl, getImage, loadImage } from '../storage/assets';
import { db } from '../storage/db';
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
  return new Blob([toSvg(t.page, { box: t.box, ids: t.ids, background, images, measure: measurer })], { type: 'image/svg+xml' });
}

export interface Options { format: Format; scale: number; transparent: boolean }

/** One PDF page per target. Pages are high-resolution images, not editable vectors. */
export async function exportPdf(targets: Target[], scale: number, transparent: boolean): Promise<Blob> {
  const { PDFDocument } = await import('pdf-lib');
  const pdf = await PDFDocument.create();
  for (const t of targets) {
    const canvas = await renderCanvas(t, scale, transparent ? null : t.page.background ?? '#ffffff');
    const png = await pdf.embedPng(new Uint8Array(await (await toBlob(canvas, 'image/png')).arrayBuffer()));
    // CSS px -> PDF points
    const w = t.box.width * 0.75, h = t.box.height * 0.75;
    pdf.addPage([w, h]).drawImage(png, { x: 0, y: 0, width: w, height: h });
  }
  return new Blob([(await pdf.save()) as BlobPart], { type: 'application/pdf' });
}

export async function exportImage(t: Target, opt: Options): Promise<Blob> {
  const solid = t.page.background ?? '#ffffff';
  const background = opt.transparent && opt.format !== 'jpeg' ? null : solid;
  if (opt.format === 'svg') return exportSvg(t, background);
  if (opt.format === 'pdf') return exportPdf([t], opt.scale, opt.transparent);
  return toBlob(await renderCanvas(t, opt.scale, background), `image/${opt.format}`, 0.92);
}

export function pdfTargets(doc: Doc, mode: 'pages' | 'frames', page: Page): Target[] {
  const list = mode === 'pages'
    ? doc.pages.map((p) => target(p, 'page', []))
    : page.order.filter((i) => page.objects[i]?.type === 'frame').map((i) => target(page, `frame:${i}`, []));
  return list.filter((t): t is Target => !!t);
}

export function download(blob: Blob, filename: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename.replace(/[\\/:*?"<>|]+/g, '-');
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}
