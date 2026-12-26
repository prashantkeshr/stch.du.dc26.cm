// Corners, a second fill and line, inner shadow and slant.
import { useState } from 'react';
import { skewObject } from '../model/design';
import * as cmd from '../store/commands';
import { useEditor } from '../store/editor';
import type { Obj } from '../model/types';
import { NumberField, fail } from '../ui/controls';
import { ColorRow } from './Inspector';

const commit = (ids: string[], fn: (o: Obj) => Partial<Obj>) => useEditor.getState().commit((p) => cmd.patch(p, ids, fn));

export function ShapeExtras({ sel }: { sel: Obj[] }) {
  const [skew, setSkew] = useState({ x: 0, y: 0 });
  const first = sel[0], ids = sel.map((o) => o.id);
  const rects = sel.every((o) => (o.type === 'rect' || o.type === 'frame') && !o.shape);
  const corners = first.corners ?? [first.radius ?? 0, first.radius ?? 0, first.radius ?? 0, first.radius ?? 0];
  const apply = () => {
    const made = sel.map((o) => skewObject(o, skew.x, skew.y));
    if (made.some((o) => !o)) return fail(new Error('Only shapes and paths can be slanted.'));
    useEditor.getState().commit((p) => ({ ...p, objects: { ...p.objects, ...Object.fromEntries(made.map((o) => [o!.id, o!])) } }));
    setSkew({ x: 0, y: 0 });
  };
  return (
    <section>
      <details>
        <summary>More styling</summary>
        {rects && (
          <div className="grid-2">
            {['Top left', 'Top right', 'Bottom right', 'Bottom left'].map((name, i) => (
              <NumberField key={name} label={name} min={0} value={corners[i]} onChange={(v) => commit(ids, () => ({ corners: corners.map((c, j) => (j === i ? v : c)) as Obj['corners'] }))} />
            ))}
          </div>
        )}
        {first.stroke && (
          <label className="field"><span>Line sits</span>
            <select aria-label="Line position" value={first.stroke.align ?? ''} onChange={(e) => commit(ids, (o) => ({ stroke: o.stroke && { ...o.stroke, align: (e.target.value || undefined) as 'inside' } }))}>
              <option value="">On the edge</option><option value="inside">Inside</option><option value="outside">Outside</option>
            </select>
          </label>
        )}
        <ColorRow label="Second fill" value={first.fill2 ?? null} onChange={(c) => commit(ids, () => ({ fill2: c ?? undefined }))} />
        <ColorRow label="Second line" value={first.stroke2?.color ?? null} onChange={(c) => commit(ids, (o) => ({ stroke2: c ? { width: 4, dash: 'solid', ...o.stroke2, color: c } : undefined }))} />
        {first.stroke2 && <NumberField label="Second width" min={0} max={200} value={first.stroke2.width} onChange={(width) => commit(ids, (o) => ({ stroke2: o.stroke2 && { ...o.stroke2, width } }))} />}
        <label className="check"><input type="checkbox" checked={!!first.innerShadow} onChange={(e) => commit(ids, () => ({ innerShadow: e.target.checked || undefined }))} />Inner shadow</label>
        <div className="grid-2">
          <NumberField label="Slant across" suffix="°" min={-75} max={75} value={skew.x} onChange={(x) => setSkew({ ...skew, x })} />
          <NumberField label="Slant down" suffix="°" min={-75} max={75} value={skew.y} onChange={(y) => setSkew({ ...skew, y })} />
        </div>
        <button type="button" className="btn" disabled={!skew.x && !skew.y} onClick={apply}>Slant shape</button>
      </details>
    </section>
  );
}
