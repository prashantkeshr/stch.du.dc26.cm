// A QR code holds little, so it carries a lighter copy: the open page, no pictures, rounded numbers, and
// only as many stroke points as fit.
import type { Doc, Obj, Page } from '../model/types';
import * as cmd from '../store/commands';
import { packShare } from './share';

const round = (_: string, v: unknown) => (typeof v === 'number' ? Math.round(v * 100) / 100 : v);

const thin = (o: Obj, step: number): Obj =>
  o.type !== 'path' || !o.points || step === 1 ? o
    : { ...o, points: o.points.filter((_, i, all) => i % step === 0 || i === all.length - 1) };

export async function packForQr(doc: Doc, limit: number, password = ''): Promise<{ code: string; pictures: number; pages: number } | null> {
  let page: Page = doc.pages.find((p) => p.id === doc.activePageId) ?? doc.pages[0];
  const stored = Object.values(page.objects).filter((o) => o.assetId).map((o) => o.id);
  if (stored.length) page = cmd.remove(page, stored);
  for (const step of [1, 2, 4, 8, 16, 32]) {
    const objects = Object.fromEntries(Object.entries(page.objects).map(([k, o]) => [k, thin(o, step)]));
    const light: Doc = { ...doc, pages: [{ ...page, objects }], activePageId: page.id, assets: {} };
    const code = await packShare(JSON.stringify({ app: 'dhurta-sketch', doc: light }, round), password);
    if (code.length <= limit) return { code, pictures: stored.length, pages: doc.pages.length - 1 };
  }
  return null;
}
