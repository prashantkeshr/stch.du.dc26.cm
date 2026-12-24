// Inspector sections for interface work: frame auto layout, prototype links and colour styles.
import { uid } from '../model/factory';
import { slides } from '../model/slides';
import { recolourToken } from '../model/tokens';
import type { AutoLayout, Obj } from '../model/types';
import * as cmd from '../store/commands';
import { useEditor } from '../store/editor';
import { NumberField } from '../ui/controls';

const commit = (ids: string[], fn: (o: Obj) => Partial<Obj>) => useEditor.getState().commit((p) => cmd.patch(p, ids, fn));
const DEFAULT_LAYOUT: AutoLayout = { direction: 'column', gap: 12, padding: 16, align: 'start', hug: false };

export function AutoLayoutPanel({ o }: { o: Obj }) {
  const l = o.layout;
  const set = (p: Partial<AutoLayout> | null) => commit([o.id], (x) => ({ layout: p === null ? undefined : { ...(x.layout ?? DEFAULT_LAYOUT), ...p } }));
  return (
    <section>
      <h3>Auto layout</h3>
      <label className="field">
        <span>Stack</span>
        <select aria-label="Stack direction" value={l?.direction ?? ''} onChange={(e) => set(e.target.value ? { direction: e.target.value as AutoLayout['direction'] } : null)}>
          <option value="">Off</option>
          <option value="column">Down</option>
          <option value="row">Across</option>
        </select>
      </label>
      {l && (
        <>
          <div className="grid-2">
            <NumberField label="Gap" value={l.gap} onChange={(gap) => set({ gap })} />
            <NumberField label="Padding" min={0} value={l.padding} onChange={(padding) => set({ padding })} />
          </div>
          <label className="field">
            <span>Align</span>
            <select value={l.align} onChange={(e) => set({ align: e.target.value as AutoLayout['align'] })}>
              <option value="start">Start</option><option value="center">Centre</option><option value="end">End</option>
            </select>
          </label>
          <label className="check"><input type="checkbox" checked={l.hug} onChange={(e) => set({ hug: e.target.checked })} />Shrink frame to fit</label>
        </>
      )}
    </section>
  );
}

export function LinkPanel({ o }: { o: Obj }) {
  const page = useEditor((s) => s.page());
  const frames = slides(page).filter((id) => id !== o.id);
  if (!frames.length && !o.link) return null;
  return (
    <section>
      <h3>Prototype</h3>
      <label className="field">
        <span>On click</span>
        <select aria-label="On click, go to" value={o.link ?? ''} onChange={(e) => commit([o.id], () => ({ link: e.target.value || undefined }))}>
          <option value="">Nothing</option>
          <option value="back">Go back</option>
          {frames.map((id) => <option key={id} value={id}>Open {page.objects[id].name}</option>)}
        </select>
      </label>
    </section>
  );
}

export function StylesPanel({ sel }: { sel: Obj[] }) {
  const tokens = useEditor((s) => s.doc.tokens) ?? [];
  const ids = sel.map((o) => o.id);
  const linked = sel[0]?.fillToken;
  const add = () => {
    const color = sel[0]?.fill ?? '#2f4fe0';
    const token = { id: uid(), name: `Colour ${tokens.length + 1}`, color };
    useEditor.getState().commitDoc((d) => ({
      ...d, tokens: [...(d.tokens ?? []), token],
      pages: d.pages.map((p) => (p.id === d.activePageId && ids.length ? cmd.patch(p, ids, () => ({ fillToken: token.id, fill: color })) : p)),
    }));
  };
  return (
    <section>
      <h3>Colour styles</h3>
      {tokens.map((t) => (
        <div className="row token" key={t.id}>
          <input type="color" key={t.color} aria-label={`${t.name} colour`} defaultValue={t.color}
            onBlur={(e) => e.target.value !== t.color && useEditor.getState().commitDoc((d) => recolourToken(d, t.id, e.target.value))} />
          <input className="token-name" aria-label="Style name" defaultValue={t.name}
            onBlur={(e) => e.target.value.trim() && e.target.value !== t.name && useEditor.getState().commitDoc((d) => ({ ...d, tokens: d.tokens!.map((x) => (x.id === t.id ? { ...x, name: e.target.value.trim() } : x)) }))} />
          {sel.length > 0 && (
            <button type="button" className={`btn${linked === t.id ? ' on' : ''}`} aria-label={`Apply ${t.name}`}
              onClick={() => commit(ids, () => ({ fill: t.color, fillToken: t.id, gradient: undefined }))}>{linked === t.id ? 'Applied' : 'Apply'}</button>
          )}
        </div>
      ))}
      {(sel.length === 0 || !!sel[0].fill) && <button type="button" className="btn" onClick={add}>{sel.length ? 'Save fill as style' : 'New colour style'}</button>}
    </section>
  );
}
