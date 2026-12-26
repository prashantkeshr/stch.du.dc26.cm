// Inspector sections for interface work: frame auto layout, prototype links and colour styles.
import { uid } from '../model/factory';
import { resizeCopy } from '../model/resize';
import { toggleCollapse } from '../model/boards';
import { FORMATS } from './StudioDialogs';
import { slides } from '../model/slides';
import { swapVariant } from '../model/components';
import { setMode, recolourToken, setSpace, setTypeStyle, typeOf } from '../model/tokens';
import type { AutoLayout, Obj, Pin } from '../model/types';
import { textHeight } from '../render/text';
import * as cmd from '../store/commands';
import { useEditor } from '../store/editor';
import { NumberField } from '../ui/controls';

const commit = (ids: string[], fn: (o: Obj) => Partial<Obj>) => useEditor.getState().commit((p) => cmd.patch(p, ids, fn));
const DEFAULT_LAYOUT: AutoLayout = { direction: 'column', gap: 12, padding: 16, align: 'start', hug: false };

export function ColumnGridPanel({ o }: { o: Obj }) {
  const set = (grid: Obj['grid']) => useEditor.getState().commit((p) => cmd.patch(p, [o.id], () => ({ grid })));
  return (
    <section>
      <h3>Column grid</h3>
      <label className="check"><input type="checkbox" checked={!!o.grid} onChange={(e) => set(e.target.checked ? { columns: 12, gutter: 16, margin: 24 } : undefined)} />Show columns</label>
      {o.grid && (
        <div className="grid-2">
          <NumberField label="Columns" min={1} max={48} value={o.grid.columns} onChange={(columns) => set({ ...o.grid!, columns })} />
          <NumberField label="Gutter" min={0} value={o.grid.gutter} onChange={(gutter) => set({ ...o.grid!, gutter })} />
          <NumberField label="Margin" min={0} value={o.grid.margin} onChange={(margin) => set({ ...o.grid!, margin })} />
        </div>
      )}
    </section>
  );
}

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
            <NumberField label="Gap" value={l.gap} onChange={(gap) => set({ gap, gapToken: undefined })} />
            <NumberField label="Padding" min={0} value={l.padding} onChange={(padding) => set({ padding, paddingToken: undefined })} />
          </div>
          <SpaceSelect o={o} kind="gap" />
          <SpaceSelect o={o} kind="padding" />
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

/** Speaker notes and copies in other sizes. */
export function FramePanel({ o }: { o: Obj }) {
  return (
    <section>
      <h3>Slide and format</h3>
      <button type="button" className="btn block" onClick={() => useEditor.getState().commit((p) => toggleCollapse(p, o.id))}>{o.meta?.folded ? 'Open this frame' : 'Fold this frame away'}</button>
      <textarea className="notes-box" aria-label="Speaker notes" rows={3} placeholder="Speaker notes" defaultValue={o.notes ?? ''} key={o.id}
        onKeyDown={(e) => e.stopPropagation()} onBlur={(e) => { if (e.target.value !== (o.notes ?? '')) commit([o.id], () => ({ notes: e.target.value || undefined })); }} />
      <select aria-label="Make a copy in another size" value="" onChange={(e) => {
        const [name, w, h] = FORMATS[Number(e.target.value)];
        const s = useEditor.getState();
        let id = '';
        s.commit((p) => { const made = resizeCopy(p, o.id, w, h, `${o.name} · ${name}`); id = made.id; return made.page; });
        s.select([id]);
      }}>
        <option value="">Copy in another size…</option>
        {FORMATS.map(([name, w, h], i) => <option key={name} value={i}>{name} {w} × {h}</option>)}
      </select>
    </section>
  );
}

export function LinkPanel({ o }: { o: Obj }) {
  const page = useEditor((s) => s.page());
  const frames = slides(page).filter((id) => id !== o.id);
  if (!frames.length && !o.link && !o.hoverFill) return null;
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
      <label className="check">
        <input type="checkbox" checked={!!o.hoverFill} onChange={(e) => commit([o.id], () => ({ hoverFill: e.target.checked ? '#ffd84d' : undefined }))} />
        Change colour on hover
        {o.hoverFill && <input type="color" aria-label="Hover colour" value={o.hoverFill} onChange={(e) => commit([o.id], () => ({ hoverFill: e.target.value }))} />}
      </label>
    </section>
  );
}

export function StylesPanel({ sel }: { sel: Obj[] }) {
  const tokens = useEditor((s) => s.doc.tokens) ?? [];
  const mode = useEditor((s) => s.doc.mode);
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
          <input type="color" key={`dark-${t.dark}`} aria-label={`${t.name} dark colour`} title="Value in dark" defaultValue={t.dark ?? t.color}
            onBlur={(e) => e.target.value !== (t.dark ?? t.color) && useEditor.getState().commitDoc((d) => {
              const next = { ...d, tokens: d.tokens!.map((x) => (x.id === t.id ? { ...x, dark: e.target.value } : x)) };
              return d.mode === 'dark' ? setMode(next, 'dark') : next;
            })} />
          {sel.length > 0 && (
            <button type="button" className={`btn${linked === t.id ? ' on' : ''}`} aria-label={`Apply ${t.name}`}
              onClick={() => commit(ids, () => ({ fill: t.color, fillToken: t.id, gradient: undefined }))}>{linked === t.id ? 'Applied' : 'Apply'}</button>
          )}
        </div>
      ))}
      {tokens.length > 0 && (
        <label className="check">
          <input type="checkbox" checked={mode === 'dark'} onChange={(e) => useEditor.getState().commitDoc((d) => setMode(d, e.target.checked ? 'dark' : 'light'))} />
          Show dark values
        </label>
      )}
      {(sel.length === 0 || !!sel[0].fill) && <button type="button" className="btn" onClick={add}>{sel.length ? 'Save fill as style' : 'New colour style'}</button>}
    </section>
  );
}

/** Picks a saved spacing for the gap or padding, or saves the current number as one. */
function SpaceSelect({ o, kind }: { o: Obj; kind: 'gap' | 'padding' }) {
  const spaces = useEditor((s) => s.doc.spaces) ?? [];
  const l = o.layout!;
  const key = kind === 'gap' ? 'gapToken' : 'paddingToken';
  const current = spaces.find((s) => s.id === l[key]);
  const label = kind === 'gap' ? 'Gap style' : 'Padding style';
  return (
    <div className="row token">
      <select aria-label={label} value={current?.id ?? ''} onChange={(e) => {
        const value = e.target.value;
        if (value === '+new') {
          const space = { id: uid(), name: `Space ${spaces.length + 1}`, value: l[kind] };
          useEditor.getState().commitDoc((d) => ({ ...d, spaces: [...(d.spaces ?? []), space] }));
          commit([o.id], (x) => ({ layout: { ...x.layout!, [key]: space.id } }));
        } else {
          const picked = spaces.find((s) => s.id === value);
          commit([o.id], (x) => ({ layout: { ...x.layout!, [key]: picked?.id, ...(picked ? { [kind]: picked.value } : {}) } }));
        }
      }}>
        <option value="">{label}: none</option>
        {spaces.map((s) => <option key={s.id} value={s.id}>{s.name} ({s.value})</option>)}
        <option value="+new">Save {l[kind]} as a style</option>
      </select>
      {current && <NumberField label={`${current.name} value`} min={0} value={current.value} onChange={(v) => useEditor.getState().commitDoc((d) => setSpace(d, current.id, v))} />}
    </div>
  );
}

export function TypeStyles({ sel }: { sel: Obj[] }) {
  const styles = useEditor((s) => s.doc.textStyles) ?? [];
  const ids = sel.map((o) => o.id);
  const first = sel[0];
  const linked = first.typeToken;
  const resize = (o: Obj, text: Obj['text']) => (o.type === 'text' ? { text, height: textHeight(text!, o.width) } : { text });
  const apply = (id: string) => {
    const { id: _i, name: _n, ...values } = styles.find((s) => s.id === id)!;
    commit(ids, (o) => ({ ...resize(o, { ...o.text!, ...values }), typeToken: id }));
  };
  return (
    <section>
      <h3>Text styles</h3>
      {styles.map((t) => (
        <div className="row token" key={t.id}>
          <input className="token-name" aria-label="Text style name" defaultValue={t.name}
            onBlur={(e) => e.target.value.trim() && e.target.value !== t.name && useEditor.getState().commitDoc((d) => ({ ...d, textStyles: d.textStyles!.map((x) => (x.id === t.id ? { ...x, name: e.target.value.trim() } : x)) }))} />
          <button type="button" className={`btn${linked === t.id ? ' on' : ''}`} aria-label={`Use ${t.name}`} onClick={() => apply(t.id)}>{linked === t.id ? 'Applied' : 'Apply'}</button>
          {linked === t.id && (
            <button type="button" className="btn" title="Give this style the look of the selected text" onClick={() => useEditor.getState().commitDoc((d) => setTypeStyle(d, t.id, typeOf(first.text!)))}>Update</button>
          )}
        </div>
      ))}
      <button type="button" className="btn" onClick={() => {
        const style = { id: uid(), name: `Text style ${styles.length + 1}`, ...typeOf(first.text!) };
        useEditor.getState().commitDoc((d) => ({ ...d, textStyles: [...(d.textStyles ?? []), style] }));
        commit(ids, () => ({ typeToken: style.id }));
      }}>Save text look as style</button>
    </section>
  );
}

const PINS: Record<'x' | 'y', [Pin, string][]> = {
  x: [['start', 'Left'], ['end', 'Right'], ['both', 'Left and right'], ['center', 'Centre'], ['scale', 'Scale']],
  y: [['start', 'Top'], ['end', 'Bottom'], ['both', 'Top and bottom'], ['center', 'Centre'], ['scale', 'Scale']],
};

export function PinPanel({ o }: { o: Obj }) {
  return (
    <section>
      <h3>When the frame is resized</h3>
      {(['x', 'y'] as const).map((axis) => (
        <label className="field" key={axis}>
          <span>{axis === 'x' ? 'Across' : 'Down'}</span>
          <select aria-label={axis === 'x' ? 'Resize rule across' : 'Resize rule down'} value={o.pin?.[axis] ?? 'start'}
            onChange={(e) => commit([o.id], (x) => ({ pin: { x: x.pin?.x ?? 'start', y: x.pin?.y ?? 'start', [axis]: e.target.value as Pin } }))}>
            {PINS[axis].map(([value, name]) => <option key={value} value={value}>{name}</option>)}
          </select>
        </label>
      ))}
    </section>
  );
}

/** Main components sharing a set name can be swapped on their copies. */
export function VariantPanel({ o }: { o: Obj }) {
  const doc = useEditor((s) => s.doc);
  const masters = doc.pages.flatMap((p) => Object.values(p.objects).filter((m) => m.component).map((m) => ({ m, page: p })));
  if (o.component) {
    const set = (change: Partial<{ set: string; name: string }>) => commit([o.id], (x) => {
      const next = { set: x.variant?.set ?? '', name: x.variant?.name ?? x.name, ...change };
      return { variant: next.set ? next : undefined };
    });
    return (
      <>
        <label className="field"><span>Variant set</span>
          <input key={o.variant?.set} aria-label="Variant set" placeholder="for example Button" defaultValue={o.variant?.set ?? ''} onBlur={(e) => e.target.value.trim() !== (o.variant?.set ?? '') && set({ set: e.target.value.trim() })} />
        </label>
        {o.variant && (
          <label className="field"><span>Variant name</span>
            <input key={o.variant.name} aria-label="Variant name" defaultValue={o.variant.name} onBlur={(e) => e.target.value.trim() && e.target.value !== o.variant!.name && set({ name: e.target.value.trim() })} />
          </label>
        )}
      </>
    );
  }
  const current = masters.find(({ m }) => m.id === o.instanceOf)?.m.variant;
  const choices = masters.filter(({ m }) => current && m.variant?.set === current.set);
  if (choices.length < 2) return null;
  return (
    <label className="field"><span>Variant</span>
      <select aria-label="Variant" value={o.instanceOf} onChange={(e) => {
        const to = choices.find(({ m }) => m.id === e.target.value)!;
        useEditor.getState().commit((p) => swapVariant(p, o.id, to.m.id, to.page));
      }}>
        {choices.map(({ m }) => <option key={m.id} value={m.id}>{m.variant!.name}</option>)}
      </select>
    </label>
  );
}
