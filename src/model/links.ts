// Web links on objects, and cards for attached sound, video and other files.
import { createObj, textStyle } from './factory';
import type { AssetMeta, Obj } from './types';

/** A link that is safe to open: web or mail only. A bare domain gets https. */
export function safeUrl(input: unknown): string | null {
  if (typeof input !== 'string') return null;
  let text = input.trim();
  if (!text || text.length > 2000) return null;
  if (!/^[a-z][a-z0-9+.-]*:/i.test(text)) {
    if (!/^[^\s/]+\.[a-z]{2,}(\/|$|\?|#)/i.test(text)) return null;
    text = `https://${text}`;
  }
  try {
    const url = new URL(text);
    return ['http:', 'https:', 'mailto:'].includes(url.protocol) ? url.href : null;
  } catch { return null; }
}

export const mediaKind = (mime: string): 'audio' | 'video' | 'file' =>
  mime.startsWith('audio/') ? 'audio' : mime.startsWith('video/') ? 'video' : 'file';

export function attachmentObject(meta: AssetMeta, x: number, y: number): Obj {
  const media = mediaKind(meta.mime);
  return createObj('rect', {
    name: media === 'audio' ? 'Audio' : media === 'video' ? 'Video' : 'File',
    x, y, width: 220, height: 64, radius: 10, fill: '#ffffff', media, assetId: meta.id,
    stroke: { color: '#2f4fe0', width: 1.5, dash: 'solid' },
    text: textStyle({ content: meta.name, size: 13, align: 'center' }),
  });
}
