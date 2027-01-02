import { uid } from '../model/factory';
import type { AssetMeta } from '../model/types';
import { db } from './db';

export const MAX_ASSET = 40 * 1024 * 1024;

/** Identifies the image by its bytes; the CDN and file pickers can report wrong types. */
export function sniffImage(head: Uint8Array): string | null {
  const ascii = String.fromCharCode(...head);
  if (head[0] === 0x89 && ascii.slice(1, 4) === 'PNG') return 'image/png';
  if (head[0] === 0xff && head[1] === 0xd8) return 'image/jpeg';
  if (ascii.startsWith('GIF8')) return 'image/gif';
  if (ascii.startsWith('RIFF') && ascii.slice(8, 12) === 'WEBP') return 'image/webp';
  if (/^ftypavi[fs]/.test(ascii.slice(4, 12))) return 'image/avif';
  if (/^\uFEFF?\s*(<\?xml|<!--|<svg|<!DOCTYPE svg)/i.test(new TextDecoder().decode(head))) return 'image/svg+xml';
  return null;
}

export function sanitizeSvg(source: string): string {
  const doc = new DOMParser().parseFromString(source, 'image/svg+xml');
  if (doc.querySelector('parsererror') || doc.documentElement.localName !== 'svg') throw new Error('That SVG file could not be read.');
  doc.querySelectorAll('script, foreignObject, iframe, object, embed, a, animate, set').forEach((n) => n.remove());
  doc.querySelectorAll('*').forEach((el) => {
    for (const a of [...el.attributes]) {
      const external = /href$/i.test(a.name) && !/^(#|data:image\/(png|jpeg|gif|webp))/i.test(a.value.trim());
      if (/^on/i.test(a.name) || external || /javascript:/i.test(a.value)) el.removeAttributeNode(a);
    }
  });
  return new XMLSerializer().serializeToString(doc.documentElement);
}

const cache = new Map<string, HTMLImageElement | HTMLCanvasElement>();
const pending = new Map<string, Promise<void>>();
const listeners = new Set<() => void>();
export const onImageReady = (fn: () => void) => {
  listeners.add(fn);
  return () => void listeners.delete(fn);
};

export function loadImage(id: string): Promise<void> {
  if (cache.has(id)) return Promise.resolve();
  let p = pending.get(id);
  if (!p) {
    p = (async () => {
      const row = await db.assets.get(id);
      if (!row) return;
      const img = new Image();
      // The object URL lives as long as the cached image does.
      img.src = URL.createObjectURL(row.blob);
      await img.decode();
      cache.set(id, img);
      listeners.forEach((fn) => fn());
    })().catch(() => undefined).finally(() => pending.delete(id));
    pending.set(id, p);
  }
  return p;
}

/** A picture still being painted: drawn from its canvas until it is stored. */
export const cacheImage = (id: string, canvas: HTMLCanvasElement) => void cache.set(id, canvas);
export const dropImage = (id: string) => void cache.delete(id);
export const refreshImages = () => listeners.forEach((fn) => fn());

export function getImage(id: string): HTMLImageElement | HTMLCanvasElement | null {
  const hit = cache.get(id);
  if (!hit) void loadImage(id);
  return hit ?? null;
}

async function dimensions(blob: Blob): Promise<{ width: number; height: number }> {
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return { width: img.naturalWidth || 512, height: img.naturalHeight || 512 };
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Identifies anything that may be kept in a project: pictures, fonts, sound, video and PDF. */
export function sniffAsset(head: Uint8Array): string | null {
  const image = sniffImage(head);
  if (image) return image;
  const ascii = String.fromCharCode(...head);
  if (ascii.startsWith('wOF2')) return 'font/woff2';
  if (ascii.startsWith('wOFF')) return 'font/woff';
  if (ascii.startsWith('OTTO')) return 'font/otf';
  if (head[0] === 0 && head[1] === 1 && head[2] === 0 && head[3] === 0) return 'font/ttf';
  if (ascii.startsWith('%PDF')) return 'application/pdf';
  if (ascii.startsWith('ID3') || (head[0] === 0xff && (head[1] & 0xe0) === 0xe0)) return 'audio/mpeg';
  if (ascii.startsWith('OggS')) return 'audio/ogg';
  if (ascii.startsWith('RIFF') && ascii.slice(8, 12) === 'WAVE') return 'audio/wav';
  if (ascii.slice(4, 8) === 'ftyp') return ascii.slice(8, 11) === 'M4A' ? 'audio/mp4' : 'video/mp4';
  if (head[0] === 0x1a && head[1] === 0x45 && head[2] === 0xdf && head[3] === 0xa3) return 'video/webm';
  return null;
}

/** Stores a file of any supported kind. Anything unrecognised is kept as a plain attachment, never run. */
export async function storeAsset(file: Blob, name: string, extra: Partial<AssetMeta> = {}): Promise<AssetMeta> {
  if (file.size > MAX_ASSET) throw new Error(`${name} is larger than 40 MB.`);
  const mime = sniffAsset(new Uint8Array(await file.slice(0, 64).arrayBuffer()));
  if (mime?.startsWith('image/')) return storeImage(file, name, extra);
  const type = mime ?? 'application/octet-stream';
  const id = extra.id ?? uid();
  await db.assets.put({ id, blob: new Blob([file], { type }) });
  return { ...extra, id, name, mime: type, width: 1, height: 1 };
}

/** Validates, sanitises and stores an image, returning its metadata. */
export async function storeImage(file: Blob, name: string, extra: Partial<AssetMeta> = {}): Promise<AssetMeta> {
  if (file.size > MAX_ASSET) throw new Error(`${name} is larger than 40 MB.`);
  const mime = sniffImage(new Uint8Array(await file.slice(0, 64).arrayBuffer()));
  if (!mime) throw new Error(`${name} is not a supported image (PNG, JPEG, WebP, AVIF, GIF or SVG).`);
  const blob = mime === 'image/svg+xml'
    ? new Blob([sanitizeSvg(await file.text())], { type: mime })
    : new Blob([file], { type: mime });
  const size = await dimensions(blob).catch(() => { throw new Error(`${name} could not be decoded.`); });
  const id = extra.id ?? uid();
  await db.assets.put({ id, blob });
  return { ...extra, id, name, mime, ...size };
}

export const blobToDataUrl = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result as string);
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
