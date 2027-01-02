import Dexie, { type Table } from 'dexie';
import { uid } from '../model/factory';
import { validateDoc } from '../model/validate';
import type { Doc } from '../model/types';

export interface ProjectRow {
  id: string;
  name: string;
  category: string;
  createdAt: number;
  updatedAt: number;
  rev: number;
  thumb: string;
}
export interface AssetRow { id: string; blob: Blob }
export interface VersionRow { id?: number; projectId: string; at: number; label: string; doc: Doc }

export class SketchDB extends Dexie {
  projects!: Table<ProjectRow, string>;
  docs!: Table<{ id: string; doc: Doc }, string>;
  assets!: Table<AssetRow, string>;
  versions!: Table<VersionRow, number>;
  constructor(name = 'dhurta-sketch') {
    super(name);
    this.version(1).stores({ projects: 'id, updatedAt, name, category', docs: 'id', assets: 'id', versions: '++id, projectId, at' });
  }
}

export const db = new SketchDB();

export class ConflictError extends Error {
  constructor() { super('This project was changed in another tab. Reload to get the latest, or use Save as a copy.'); }
}

/** Writes the document only if nobody else saved since we loaded `rev`. Returns the new rev. */
export async function saveDoc(doc: Doc, rev: number, thumb?: string, category?: string): Promise<number> {
  return db.transaction('rw', db.projects, db.docs, async () => {
    const row = await db.projects.get(doc.id);
    if (row && row.rev !== rev) throw new ConflictError();
    const next = rev + 1;
    await db.projects.put({
      id: doc.id, name: doc.name, createdAt: doc.createdAt, updatedAt: doc.updatedAt, rev: next,
      category: category ?? row?.category ?? 'Canvas', thumb: thumb ?? row?.thumb ?? '',
    });
    await db.docs.put({ id: doc.id, doc });
    return next;
  });
}

export async function loadDoc(id: string): Promise<{ doc: Doc; rev: number } | null> {
  const [row, body] = await Promise.all([db.projects.get(id), db.docs.get(id)]);
  return row && body ? { doc: validateDoc(body.doc), rev: row.rev } : null;
}

export async function duplicateProject(id: string): Promise<string | null> {
  const loaded = await loadDoc(id);
  const row = await db.projects.get(id);
  if (!loaded || !row) return null;
  const now = Date.now();
  const doc = { ...loaded.doc, id: uid(), name: `${loaded.doc.name} copy`, createdAt: now, updatedAt: now };
  await saveDoc(doc, 0, row.thumb, row.category);
  return doc.id;
}

export async function renameProject(id: string, name: string) {
  await db.transaction('rw', db.projects, db.docs, async () => {
    const [row, body] = await Promise.all([db.projects.get(id), db.docs.get(id)]);
    if (!row || !body) return;
    await db.projects.put({ ...row, name, rev: row.rev + 1, updatedAt: Date.now() });
    await db.docs.put({ id, doc: { ...body.doc, name } });
  });
}

export async function deleteProject(id: string) {
  await db.transaction('rw', db.projects, db.docs, db.versions, async () => {
    await db.projects.delete(id);
    await db.docs.delete(id);
    await db.versions.where('projectId').equals(id).delete();
  });
  await collectAssets();
}

/** Removes image blobs no document or version refers to. */
export async function collectAssets() {
  await db.transaction('rw', db.docs, db.versions, db.assets, async () => {
    const used = new Set<string>();
    await db.docs.each((d) => Object.keys(d.doc.assets).forEach((a) => used.add(a)));
    await db.versions.each((v) => Object.keys(v.doc.assets).forEach((a) => used.add(a)));
    const dead = (await db.assets.toCollection().primaryKeys()).filter((k) => !used.has(k));
    await db.assets.bulkDelete(dead);
  });
}

/**
 * Every paint stroke stores a new picture. Those no project or version points at are removed, but only while
 * no tab has an editor open, because its undo history may still want them.
 */
export async function collectPaint() {
  const sweep = () => db.transaction('rw', db.docs, db.versions, db.assets, async () => {
    const used = new Set<string>();
    await db.docs.each((d) => Object.keys(d.doc.assets).forEach((a) => used.add(a)));
    await db.versions.each((v) => Object.keys(v.doc.assets).forEach((a) => used.add(a)));
    const dead = (await db.assets.where('id').startsWith('paint-').primaryKeys()).filter((k) => !used.has(k));
    await db.assets.bulkDelete(dead);
  });
  await navigator.locks?.request('dsketch-editing', { ifAvailable: true }, (lock) => (lock ? sweep() : undefined));
}

const KEEP_VERSIONS = 20;
export async function addVersion(doc: Doc, label: string) {
  await db.versions.add({ projectId: doc.id, at: Date.now(), label, doc });
  const all = await db.versions.where('projectId').equals(doc.id).sortBy('at');
  await db.versions.bulkDelete(all.slice(0, Math.max(0, all.length - KEEP_VERSIONS)).map((v) => v.id!));
}
export const listVersions = async (projectId: string) =>
  (await db.versions.where('projectId').equals(projectId).sortBy('at')).reverse();

export async function storageEstimate(): Promise<{ usage: number; quota: number } | null> {
  if (!navigator.storage?.estimate) return null;
  const e = await navigator.storage.estimate();
  return { usage: e.usage ?? 0, quota: e.quota ?? 0 };
}
