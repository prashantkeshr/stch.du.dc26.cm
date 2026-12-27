// Turnable solids, and depth for flat shapes. Both end up as ordinary editable shapes.
import { useState } from 'react';
import { SOLIDS, extrude, mesh, render, toObj, type SolidKind } from '../model/solid';
import { vectorPath } from '../model/vector';
import * as cmd from '../store/commands';
import { useEditor } from '../store/editor';
import { download } from '../export/exporter';
import { Dialog, fail } from '../ui/controls';
import { viewCenter } from './Canvas';
import { place } from './shapeActions';

export function SolidDialog({ onClose }: { onClose: () => void }) {
  const [kind, setKind] = useState<SolidKind>('box');
  const [view, setView] = useState({ yaw: 35, pitch: 28, size: 180, color: '#4a6fd4' });
  const [depth, setDepth] = useState(40);
  const slider = (label: string, key: 'yaw' | 'pitch' | 'size', min: number, max: number) => (
    <label className="field"><span>{label}</span><input type="range" aria-label={label} min={min} max={max} value={view[key]} onChange={(e) => setView({ ...view, [key]: Number(e.target.value) })} /></label>
  );
  const preview = render(mesh(kind), { ...view, size: 90, at: { x: 0, y: 0 } });

  const deepen = () => {
    const s = useEditor.getState(), page = s.page();
    let next = page;
    for (const id of s.selection) {
      const o = page.objects[id];
      const sides = o && extrude(o, depth);
      if (!sides) continue;
      const list = o.parentId ? next.objects[o.parentId].children! : next.order;
      const at = list.indexOf(id);
      // The sides go just beneath the shape they belong to.
      for (const side of sides) next = cmd.addObj(next, { ...side, parentId: o.parentId });
      const added = new Set(sides.map((x) => x.id));
      const rest = (o.parentId ? next.objects[o.parentId].children! : next.order).filter((x) => !added.has(x));
      const order = [...rest.slice(0, at), ...sides.map((x) => x.id), ...rest.slice(at)];
      next = o.parentId ? { ...next, objects: { ...next.objects, [o.parentId]: { ...next.objects[o.parentId], children: order } } } : { ...next, order };
    }
    if (next === page) return fail(new Error('Select a filled shape first.'));
    s.commit(() => next);
    onClose();
  };

  return (
    <Dialog title="3D shapes and depth" onClose={onClose} wide>
      <label className="field"><span>Solid</span><select aria-label="Solid" value={kind} onChange={(e) => setKind(e.target.value as SolidKind)}>{SOLIDS.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
      <svg className="solid-preview" viewBox="-90 -90 180 180" role="img" aria-label="Preview of the solid">
        {preview.map((o) => <path key={o.id} d={vectorPath(o)} fill={o.fill!} stroke={o.fill!} strokeWidth={0.5} />)}
      </svg>
      {slider('Turn', 'yaw', -180, 180)}
      {slider('Tilt', 'pitch', -90, 90)}
      {slider('Size', 'size', 40, 600)}
      <label className="field"><span>Colour</span><input type="color" className="swatch custom" aria-label="Solid colour" value={view.color} onChange={(e) => setView({ ...view, color: e.target.value })} /></label>
      <div className="btn-row">
        <button type="button" className="btn primary" onClick={() => { place(render(mesh(kind), { ...view, at: viewCenter() }), SOLIDS.find((s) => s[0] === kind)![1]); onClose(); }}>Add to board</button>
        <button type="button" className="btn" onClick={() => download(new Blob([toObj(mesh(kind))], { type: 'model/obj' }), `${kind}.obj`)}>Download .obj</button>
      </div>
      <h3 className="check-head">Give the selected shape depth</h3>
      <label className="field"><span>Depth</span><input type="range" aria-label="Depth" min={5} max={300} value={depth} onChange={(e) => setDepth(Number(e.target.value))} /></label>
      <button type="button" className="btn" onClick={deepen}>Add depth</button>
    </Dialog>
  );
}
