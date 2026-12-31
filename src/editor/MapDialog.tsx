// Geographic maps: open a GeoJSON file, colour it from a table, add pins, routes and a scale bar.
import { useState } from 'react';
import { createObj } from '../model/factory';
import { geoObjects, pinObjects, readTable, scaleBar, shadeRegions } from '../model/geo';
import { selectionBounds } from '../model/tree';
import * as cmd from '../store/commands';
import { useEditor } from '../store/editor';
import { Dialog, fail, toast } from '../ui/controls';
import { viewCenter } from './Canvas';
import { place } from './shapeActions';
import { ReadyMaps } from './ReadyMaps';

export function MapDialog({ onClose }: { onClose: () => void }) {
  const [table, setTable] = useState('');
  const [color, setColor] = useState('#c0164a');
  const [pin, setPin] = useState('');
  const run = (fn: () => void) => () => { try { fn(); onClose(); } catch (e) { fail(e); } };

  const open = async (file: File) => {
    try {
      const c = viewCenter();
      place(geoObjects(await file.text(), { x: c.x - 400, y: c.y - 250 }), file.name.replace(/\.(geo)?json$/i, '') || 'Map');
      onClose();
    } catch (e) { fail(e); }
  };
  const shade = run(() => {
    const s = useEditor.getState();
    const out = shadeRegions(Object.values(s.page().objects), readTable(table), color);
    s.commit((p) => {
      // Colouring again replaces the old key.
      const old = p.order.filter((id) => p.objects[id].name === 'Map key');
      const painted = cmd.patch(cmd.remove(p, old), [...out.fills.keys()], (o) => ({ fill: out.fills.get(o.id)! }));
      const grouped = cmd.group(out.legend.reduce((page, o) => cmd.addObj(page, o), painted), out.legend.map((o) => o.id));
      return grouped.id ? cmd.patch(grouped.page, [grouped.id], () => ({ name: 'Map key' })) : grouped.page;
    });
    if (out.missed.length) toast(`Not found on the map: ${out.missed.slice(0, 5).join(', ')}`);
  });
  const route = run(() => {
    const s = useEditor.getState(), page = s.page();
    const stops = s.selection.map((id) => selectionBounds(page, [id])!).map((b) => ({ x: b.x + b.width / 2, y: b.y + b.height / 2 }));
    if (stops.length < 2) throw new Error('Select two or more places or pins first, in the order to visit them.');
    const x = Math.min(...stops.map((p) => p.x)), y = Math.min(...stops.map((p) => p.y));
    const width = Math.max(...stops.map((p) => p.x)) - x, height = Math.max(...stops.map((p) => p.y)) - y;
    place([createObj('path', { name: 'Route', x, y, width, height, stroke: { color: '#c0164a', width: 3, dash: 'dashed' }, points: stops.map((p) => [width ? (p.x - x) / width : 0, height ? (p.y - y) / height : 0]) })], 'Route');
  });
  const bar = run(() => {
    const s = useEditor.getState();
    const onMap = Object.values(s.page().objects).find((o) => typeof o.meta?.mpp === 'number');
    if (!onMap) throw new Error('Open a map first. A scale bar needs to know the real distances.');
    const c = viewCenter();
    place(scaleBar(onMap.meta!.mpp as number, { x: c.x, y: c.y }), 'Scale bar');
  });

  return (
    <Dialog title="Maps" onClose={onClose} wide>
      <ReadyMaps onAdded={onClose} />
      <label className="field"><span>Open a GeoJSON map</span><input type="file" aria-label="Map file" accept=".geojson,.json,application/geo+json,application/json" onChange={(e) => { const f = e.target.files?.[0]; if (f) void open(f); e.target.value = ''; }} /></label>
      <h3 className="check-head">Colour places from numbers</h3>
      <textarea className="code" aria-label="Place values" rows={5} placeholder={'Kerala, 96\nBihar, 71'} value={table} onChange={(e) => setTable(e.target.value)} />
      <div className="btn-row">
        <input type="color" className="swatch custom" aria-label="Map colour" value={color} onChange={(e) => setColor(e.target.value)} />
        <button type="button" className="btn" disabled={!table.trim()} onClick={shade}>Colour the map</button>
      </div>
      <h3 className="check-head">Pins, routes and scale</h3>
      <div className="btn-row">
        <input aria-label="Pin name" placeholder="Pin name" value={pin} onChange={(e) => setPin(e.target.value)} />
        <button type="button" className="btn" onClick={run(() => place(pinObjects(pin.slice(0, 60), viewCenter()), pin || 'Pin'))}>Add pin</button>
      </div>
      <div className="btn-row">
        <button type="button" className="btn" onClick={route}>Route through selection</button>
        <button type="button" className="btn" onClick={bar}>Add scale bar</button>
      </div>
    </Dialog>
  );
}
