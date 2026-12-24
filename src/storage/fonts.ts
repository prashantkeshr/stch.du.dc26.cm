// Fonts the user adds to a project. They travel with the project file and into SVG exports.
import { FONTS } from '../model/factory';
import type { Doc } from '../model/types';
import { blobToDataUrl, storeAsset } from './assets';
import { db } from './db';

export const fontName = (file: string) => file.replace(/\.(woff2?|ttf|otf)$/i, '').replace(/[^\w \-]/g, '').trim().slice(0, 60) || 'My font';

export const projectFonts = (doc: Doc) => Object.values(doc.assets).filter((a) => a.mime.startsWith('font/'));

const loaded = new Set<string>();
export async function loadFonts(doc: Doc): Promise<boolean> {
  let added = false;
  for (const meta of projectFonts(doc)) {
    if (loaded.has(meta.id)) continue;
    const row = await db.assets.get(meta.id);
    if (!row) continue;
    try {
      const face = new FontFace(meta.name, await row.blob.arrayBuffer());
      await face.load();
      document.fonts.add(face);
      loaded.add(meta.id);
      added = true;
    } catch { /* a damaged font falls back to the default */ }
  }
  return added;
}

export async function addFont(file: File) {
  const meta = await storeAsset(file, fontName(file.name));
  if (!meta.mime.startsWith('font/')) throw new Error(`${file.name} is not a font file (TTF, OTF, WOFF or WOFF2).`);
  return FONTS.includes(meta.name) ? { ...meta, name: `${meta.name} (added)` } : meta;
}

export async function fontFaceCss(doc: Doc): Promise<string> {
  const rules = await Promise.all(projectFonts(doc).map(async (meta) => {
    const row = await db.assets.get(meta.id);
    return row ? `@font-face{font-family:'${fontName(meta.name)}';src:url(${await blobToDataUrl(row.blob)})}` : '';
  }));
  return rules.join('');
}

type LocalFonts = () => Promise<{ family: string }[]>;
export const canListSystemFonts = () => 'queryLocalFonts' in window;
/** Asks the browser for the computer's own fonts; the browser shows its own permission prompt. */
export async function systemFonts(): Promise<string[]> {
  const list = await (window as unknown as { queryLocalFonts: LocalFonts }).queryLocalFonts();
  return [...new Set(list.map((f) => f.family.replace(/[^\w \-]/g, '')))].filter((f) => f && !FONTS.includes(f));
}
