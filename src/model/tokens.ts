// Colour styles: named colours that objects link to, so changing one restyles them all.
import * as cmd from '../store/commands';
import type { Doc } from './types';

export function recolourToken(doc: Doc, id: string, color: string): Doc {
  return {
    ...doc,
    tokens: (doc.tokens ?? []).map((t) => (t.id === id ? { ...t, color } : t)),
    pages: doc.pages.map((page) => {
      const linked = Object.values(page.objects).filter((o) => o.fillToken === id);
      // The token is passed along so the change does not count as a manual colour.
      return linked.length ? cmd.patch(page, linked.map((o) => o.id), () => ({ fill: color, fillToken: id, gradient: undefined })) : page;
    }),
  };
}
