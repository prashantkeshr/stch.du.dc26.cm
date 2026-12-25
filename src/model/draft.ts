// What is being typed is kept aside until it is placed, so closing the tab cannot lose it.
import * as cmd from '../store/commands';
import type { Doc, Obj, Run } from './types';

export interface Draft { doc: string; page: string; obj: Obj; content: string; runs?: Run[] }

const KEY = 'dsketch:draft';
export const keepDraft = (d: Draft) => { try { localStorage.setItem(KEY, JSON.stringify(d)); } catch { /* storage full: the box still saves when closed */ } };
export const dropDraft = () => localStorage.removeItem(KEY);
export function readDraft(): Draft | null {
  try { return JSON.parse(localStorage.getItem(KEY) ?? 'null') as Draft | null; } catch { return null; }
}

/** The document with the draft put back, or null when there is nothing to restore. */
export function applyDraft(doc: Doc, d: Draft): Doc | null {
  const content = d.content.replace(/\s+$/, '');
  const page = doc.pages.find((p) => p.id === d.page);
  if (d.doc !== doc.id || !content || !page) return null;
  const had = page.objects[d.obj.id];
  if ((had?.text?.content ?? '') === content) return null;
  const text = { ...(had ?? d.obj).text!, content, runs: d.runs };
  const next = had ? cmd.patch(page, [had.id], () => ({ text })) : cmd.addObj(page, { ...d.obj, text }, null);
  return { ...doc, updatedAt: Date.now(), pages: doc.pages.map((p) => (p.id === page.id ? next : p)) };
}
