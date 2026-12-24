// Every project in one file, and back again. Restoring never overwrites what is already here.
import { strFromU8, strToU8, unzip, zip, type Zippable } from 'fflate';
import { db, loadDoc, saveDoc } from '../storage/db';
import { importProject, toZipFile } from './project';

interface Entry { id: string; name: string; category: string; thumb: string }

export async function backupAll(): Promise<Blob> {
  const files: Zippable = {};
  const projects: Entry[] = [];
  for (const row of await db.projects.toArray()) {
    const loaded = await loadDoc(row.id);
    if (!loaded) continue;
    files[`projects/${projects.length}.zip`] = [new Uint8Array(await (await toZipFile(loaded.doc)).arrayBuffer()), { level: 0 }];
    projects.push({ id: row.id, name: row.name, category: row.category, thumb: row.thumb });
  }
  files['backup.json'] = strToU8(JSON.stringify({ app: 'dhurta-sketch', projects }));
  const bytes = await new Promise<Uint8Array>((res, rej) => zip(files, (e, d) => (e ? rej(e) : res(d))));
  return new Blob([bytes as BlobPart], { type: 'application/zip' });
}

export async function restoreBackup(file: Blob): Promise<{ restored: number; skipped: number }> {
  let entries: Record<string, Uint8Array>;
  let list: Entry[];
  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    let total = 0;
    entries = await new Promise((res, rej) => unzip(bytes, { filter: (f) => (total += f.originalSize) < 2e9 }, (e, d) => (e ? rej(e) : res(d))));
    list = JSON.parse(strFromU8(entries['backup.json'])).projects;
    if (!Array.isArray(list)) throw new Error('no list');
  } catch {
    throw new Error('That file is not a Dhurta Sketch backup.');
  }
  let restored = 0, skipped = 0;
  for (const [i, entry] of list.entries()) {
    const data = entries[`projects/${i}.zip`];
    if (!data || typeof entry.id !== 'string' || (await db.projects.get(entry.id))) { skipped++; continue; }
    try {
      const { doc } = await importProject(new Blob([data as BlobPart]));
      const thumb = typeof entry.thumb === 'string' && entry.thumb.startsWith('data:image/') ? entry.thumb : '';
      await saveDoc({ ...doc, id: entry.id }, 0, thumb, String(entry.category ?? 'Canvas'));
      restored++;
    } catch { skipped++; }
  }
  return { restored, skipped };
}
