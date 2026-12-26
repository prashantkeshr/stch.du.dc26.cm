// Colour styles: named colours that objects link to, so changing one restyles them all.
import * as cmd from '../store/commands';
import type { Doc, TextStyle, TypeValues } from './types';

const paintLinked = (doc: Doc, id: string, color: string): Doc => ({
  ...doc,
  pages: doc.pages.map((page) => {
      const linked = Object.values(page.objects).filter((o) => o.fillToken === id);
      // The token is passed along so the change does not count as a manual colour.
      return linked.length ? cmd.patch(page, linked.map((o) => o.id), () => ({ fill: color, fillToken: id, gradient: undefined })) : page;
  }),
});

/** Changes the value of a colour style that is showing now. */
export function recolourToken(doc: Doc, id: string, color: string): Doc {
  const tokens = (doc.tokens ?? []).map((t) => (t.id === id ? (doc.mode === 'dark' ? { ...t, dark: color } : { ...t, color }) : t));
  return paintLinked({ ...doc, tokens }, id, color);
}

/** Shows the light or dark value of every colour style. */
export function setMode(doc: Doc, mode: 'light' | 'dark'): Doc {
  const next: Doc = { ...doc, mode: mode === 'dark' ? 'dark' : undefined };
  return (doc.tokens ?? []).reduce((d, t) => paintLinked(d, t.id, mode === 'dark' ? t.dark ?? t.color : t.color), next);
}

export const TYPE_KEYS = ['font', 'size', 'weight', 'italic', 'lineHeight', 'letterSpacing'] as const;
export const typeOf = (t: TextStyle): TypeValues => Object.fromEntries(TYPE_KEYS.map((k) => [k, t[k]])) as unknown as TypeValues;

/** Changes a saved text style and everything that follows it. */
export function setTypeStyle(doc: Doc, id: string, change: Partial<TypeValues>): Doc {
  const styles = (doc.textStyles ?? []).map((s) => (s.id === id ? { ...s, ...change } : s));
  const style = styles.find((s) => s.id === id)!;
  return {
    ...doc,
    textStyles: styles,
    pages: doc.pages.map((page) => {
      const linked = Object.values(page.objects).filter((o) => o.typeToken === id && o.text);
      return linked.length ? cmd.patch(page, linked.map((o) => o.id), (o) => ({ text: { ...o.text!, ...typeOf(style as unknown as TextStyle) }, typeToken: id })) : page;
    }),
  };
}

/** Changes a saved spacing and every auto layout gap or padding that follows it. */
export function setSpace(doc: Doc, id: string, value: number): Doc {
  return {
    ...doc,
    spaces: (doc.spaces ?? []).map((s) => (s.id === id ? { ...s, value } : s)),
    pages: doc.pages.map((page) => {
      const linked = Object.values(page.objects).filter((o) => o.layout?.gapToken === id || o.layout?.paddingToken === id);
      return linked.length ? cmd.patch(page, linked.map((o) => o.id), (o) => ({
        layout: { ...o.layout!, ...(o.layout!.gapToken === id ? { gap: value } : {}), ...(o.layout!.paddingToken === id ? { padding: value } : {}) },
      })) : page;
    }),
  };
}
