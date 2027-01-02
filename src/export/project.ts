import { strFromU8, strToU8, unzip, zip, type Zippable } from 'fflate';
import { uid } from '../model/factory';
import { validateDoc } from '../model/validate';
import type { Doc } from '../model/types';
import { blobToDataUrl, storeAsset } from '../storage/assets';
import { db } from '../storage/db';

const EXT: Record<string, string> = {
  'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/avif': 'avif', 'image/gif': 'gif', 'image/svg+xml': 'svg',
};

export async function toJsonFile(doc: Doc): Promise<Blob> {
  const data: Record<string, string> = {};
  for (const id of Object.keys(doc.assets)) {
    const row = await db.assets.get(id);
    if (row) data[id] = await blobToDataUrl(row.blob);
  }
  return new Blob([JSON.stringify({ app: 'dhurta-sketch', doc, assetData: data })], { type: 'application/json' });
}

export async function toZipFile(doc: Doc): Promise<Blob> {
  const files: Zippable = { 'project.json': strToU8(JSON.stringify({ app: 'dhurta-sketch', doc })) };
  for (const [id, meta] of Object.entries(doc.assets)) {
    const row = await db.assets.get(id);
    if (row) files[`assets/${id}.${EXT[meta.mime] ?? 'bin'}`] = [new Uint8Array(await row.blob.arrayBuffer()), { level: 0 }];
  }
  const bytes = await new Promise<Uint8Array>((res, rej) => zip(files, (e, d) => (e ? rej(e) : res(d))));
  return new Blob([bytes as BlobPart], { type: 'application/zip' });
}

/** Imports a .json or .zip project as a new local copy. */
export async function importProject(file: Blob): Promise<{ doc: Doc; missing: number }> {
  const head = new Uint8Array(await file.slice(0, 2).arrayBuffer());
  let raw: { doc?: unknown; assetData?: Record<string, unknown> };
  const blobs = new Map<string, Blob>();
  try {
    if (head[0] === 0x50 && head[1] === 0x4b) {
      let total = 0;
      const bytes = new Uint8Array(await file.arrayBuffer());
      const entries = await new Promise<Record<string, Uint8Array>>((res, rej) =>
        unzip(bytes, { filter: (f) => (total += f.originalSize) < 500e6 }, (e, d) => (e ? rej(e) : res(d))));
      raw = JSON.parse(strFromU8(entries['project.json']));
      for (const [name, data] of Object.entries(entries)) {
        const m = /^assets\/([\w-]+)\.\w+$/.exec(name);
        if (m) blobs.set(m[1], new Blob([data as BlobPart]));
      }
    } else raw = JSON.parse(await file.text());
  } catch {
    throw new Error('That file could not be read. Choose a .dsketch.json or .dsketch.zip project.');
  }
  const doc = validateDoc(raw.doc);
  for (const [id, url] of Object.entries(raw.assetData ?? {}))
    // Only data URLs: a project file must never make the app fetch from the network.
    if (typeof url === 'string' && url.startsWith('data:')) blobs.set(id, await (await fetch(url)).blob());

  const assets: Doc['assets'] = {};
  const renameAssets = (o: Doc['pages'][number]['objects'][string], names: Map<string, string>) => {
    const hidden = typeof o.meta?.hidden === 'string' ? names.get(o.meta.hidden) : undefined;
    return { ...o, ...(o.assetId && names.has(o.assetId) ? { assetId: names.get(o.assetId) } : {}), ...(hidden ? { meta: { ...o.meta, hidden } } : {}) };
  };
  const renamed = new Map<string, string>();
  let missing = 0;
  for (const [id, meta] of Object.entries(doc.assets)) {
    const blob = blobs.get(id);
    const newId = uid();
    try {
      if (!blob) throw new Error('missing');
      assets[newId] = await storeAsset(blob, meta.name, { id: newId, credit: meta.credit, source: meta.source });
      renamed.set(id, newId);
    } catch {
      // Keep the reference so nothing is silently dropped.
      assets[id] = meta;
      missing++;
    }
  }
  const now = Date.now();
  return {
    missing,
    doc: {
      ...doc, id: uid(), updatedAt: now, assets,
      pages: doc.pages.map((p) => ({
        ...p,
        objects: Object.fromEntries(Object.entries(p.objects).map(([k, o]) =>
          [k, renameAssets(o, renamed)])),
      })),
    },
  };
}
