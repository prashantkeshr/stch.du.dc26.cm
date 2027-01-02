// Insert ready-made things, and reshape or repeat what is selected.
import { useState } from 'react';
import { barcodeObjects, calendar, ganttObjects, mathText, mockup, qrObjects } from '../model/inserts';
import { createObj, textStyle, uid } from '../model/factory';
import { comicPanels, PANELS, screenTone, speedLines } from '../model/comics';
import { LESSONS, lessonSheet } from '../model/lessons';
import { PRODUCTS, productMockup, type Product } from '../model/mockups';
import * as cmd from '../store/commands';
import { useEditor } from '../store/editor';
import { arcPoints } from '../model/offset';
import { gridSlots, GRIDS } from '../model/collage';
import { fromWorld } from '../model/path';
import type { Obj } from '../model/types';
import { Dialog, fail } from '../ui/controls';
import { viewCenter } from './Canvas';
import { addMeasurement, applyFooter, masterFromSelection, offsetSelected, outlineStroke, place } from './shapeActions';

const KINDS = [['grid', 'Photo grid'], ['qr', 'QR code'], ['barcode', 'Barcode'], ['equation', 'Equation'], ['calendar', 'Calendar'], ['gantt', 'Gantt chart'], ['mockup', 'Device mock-up'], ['arc', 'Arc (compass)'], ['shape', 'Offset, outline, measure'], ['frames', 'Page numbers and master'], ['comic', 'Comic panels'], ['speed', 'Speed lines'], ['tone', 'Screen tone'], ['product', 'Product mock-up'], ['lesson', 'Drawing lesson']] as const;
type Kind = (typeof KINDS)[number][0];

export function MakeDialog({ onClose }: { onClose: () => void }) {
  const [kind, setKind] = useState<Kind>('qr');
  const [layout, setLayout] = useState('2x2');
  const [text, setText] = useState('https://sketch.dhurta.com');
  const [month, setMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [tasks, setTasks] = useState('Plan, 2026-12-01, 3\nDesign, 2026-12-04, 5\nBuild, 2026-12-09, 8');
  const [maths, setMaths] = useState('E = mc^2');
  const [device, setDevice] = useState<'phone' | 'browser' | 'laptop'>('phone');
  const [arc, setArc] = useState({ r: 120, from: 0, to: 180 });
  const [gap, setGap] = useState(10);
  const [footer, setFooter] = useState('');
  const [numbers, setNumbers] = useState(true);
  const [panels, setPanels] = useState('four');
  const [lines, setLines] = useState<'focus' | 'side'>('focus');
  const [tone, setTone] = useState({ spacing: 10, fade: true });
  const [product, setProduct] = useState<Product>('tshirt');
  const [lesson, setLesson] = useState('Cube');

  const put = (make: (x: number, y: number) => Obj[], name: string) => {
    try {
      const c = viewCenter();
      const made = make(c.x - 150, c.y - 120);
      if (!made.length) return fail(new Error('Nothing to add. Check what you typed.'));
      place(made, name);
      onClose();
    } catch (e) { fail(e); }
  };
  const done = (run: () => void) => () => { run(); onClose(); };

  /** The selected thing's box, or a square in view: speed lines and tone fill it. */
  const region = () => {
    const s = useEditor.getState(), o = s.selection.length === 1 ? s.page().objects[s.selection[0]] : undefined, c = viewCenter();
    return o ? { x: o.x, y: o.y, width: o.width, height: o.height } : { x: c.x - 200, y: c.y - 200, width: 400, height: 400 };
  };
  /** A selected picture is copied onto the product, fitted into its print area. */
  const addProduct = () => {
    const s = useEditor.getState(), o = s.selection.length === 1 ? s.page().objects[s.selection[0]] : undefined, c = viewCenter();
    const { objects, area } = productMockup(product, c.x - 220, c.y - 260);
    if (o?.type === 'image') {
      const k = Math.min(area.width / o.width, area.height / o.height);
      objects.push({ ...o, id: uid(), name: 'Design', parentId: null, rotation: 0, width: o.width * k, height: o.height * k, x: area.x + (area.width - o.width * k) / 2, y: area.y + (area.height - o.height * k) / 2 });
    } else objects.push(createObj('rect', { name: 'Print area', ...area, fill: null, stroke: { color: '#c0164a', width: 1.5, dash: 'dashed' } }));
    place(objects, 'Mock-up');
    onClose();
  };

  const insert = () => {
    if (kind === 'comic') {
      // Not grouped, so each panel can be drawn in on its own.
      const c = viewCenter(), s = useEditor.getState();
      const made = comicPanels(panels, { x: c.x - 300, y: c.y - 400, width: 600, height: 800 }).map((b, i) => createObj('rect', { name: `Panel ${i + 1}`, ...b, fill: '#ffffff', stroke: { color: '#16171c', width: 3, dash: 'solid' } }));
      s.commit((p) => made.reduce((page, o) => cmd.addObj(page, o), p));
      s.select(made.map((o) => o.id));
      onClose();
    }
    if (kind === 'speed') { const b = region(); place([speedLines(lines, b)], 'Speed lines'); onClose(); }
    if (kind === 'tone') { const b = region(); place([screenTone(b, tone.spacing, tone.fade)], 'Screen tone'); onClose(); }
    if (kind === 'product') addProduct();
    if (kind === 'lesson') put((x, y) => lessonSheet(lesson, x - 200, y), `${lesson} lesson`);
    if (kind === 'grid') {
      // Not grouped, so each slot can be clicked and filled on its own.
      const c = viewCenter(), s = useEditor.getState();
      const slots = gridSlots(layout, 600, 600, 12).map((b, i) => createObj('rect', { name: `Photo slot ${i + 1}`, x: c.x - 300 + b.x, y: c.y - 300 + b.y, width: b.width, height: b.height, fill: '#d9dbe3', stroke: null, meta: { slot: true } }));
      s.commit((p) => slots.reduce((page, o) => cmd.addObj(page, o), p));
      s.select(slots.map((o) => o.id));
      onClose();
    }
    if (kind === 'qr') put((x, y) => qrObjects(text, x, y), 'QR code');
    if (kind === 'barcode') put((x, y) => barcodeObjects(text, x, y), 'Barcode');
    if (kind === 'equation') put((x, y) => [createObj('text', { name: 'Equation', x, y, width: 420, height: 40, text: textStyle({ content: mathText(maths), size: 28, font: 'Source Serif 4 Variable' }) })], 'Equation');
    if (kind === 'calendar') { const [y0, m] = month.split('-').map(Number); put((x, y) => calendar(y0, m - 1, x - 40, y - 60), 'Calendar'); }
    if (kind === 'gantt') put((x, y) => ganttObjects(tasks, x - 180, y), 'Gantt chart');
    if (kind === 'mockup') put((x, y) => mockup(device, x - 100, y - 100), 'Mock-up');
    if (kind === 'arc') put((x, y) => [createObj('vector', { name: 'Arc', fill: null, ...fromWorld([{ closed: false, nodes: arcPoints(x + 150, y + 120, arc.r, arc.from, arc.to).map((p) => ({ p })) }]) })], 'Arc');
  };

  return (
    <Dialog title="Insert and make" onClose={onClose} wide>
      <label className="field"><span>What</span>
        <select aria-label="What to make" value={kind} onChange={(e) => setKind(e.target.value as Kind)}>{KINDS.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select>
      </label>
      {kind === 'grid' && <>
        <label className="field"><span>Layout</span><select aria-label="Grid layout" value={layout} onChange={(e) => setLayout(e.target.value)}>{GRIDS.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
        <p className="hint">Drop a picture onto a slot, or select a slot and use Choose picture.</p>
      </>}
      {(kind === 'qr' || kind === 'barcode') && <label className="field"><span>Content</span><input aria-label="Content" value={text} onChange={(e) => setText(e.target.value)} /></label>}
      {kind === 'equation' && <>
        <label className="field"><span>Equation</span><input aria-label="Equation" value={maths} onChange={(e) => setMaths(e.target.value)} /></label>
        <p className="hint">Preview: {mathText(maths)}. Understands ^, _, \frac, \sqrt, \pi, \sum, \le and similar.</p>
      </>}
      {kind === 'calendar' && <label className="field"><span>Month</span><input type="month" aria-label="Month" value={month} onChange={(e) => setMonth(e.target.value)} /></label>}
      {kind === 'gantt' && <label className="field"><span>Task, start date, days</span><textarea aria-label="Tasks" rows={6} value={tasks} onChange={(e) => setTasks(e.target.value)} /></label>}
      {kind === 'mockup' && <label className="field"><span>Device</span><select aria-label="Device" value={device} onChange={(e) => setDevice(e.target.value as typeof device)}><option value="phone">Phone</option><option value="browser">Browser window</option><option value="laptop">Laptop</option></select></label>}
      {kind === 'comic' && <label className="field"><span>Layout</span><select aria-label="Panel layout" value={panels} onChange={(e) => setPanels(e.target.value)}>{PANELS.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>}
      {kind === 'speed' && <>
        <label className="field"><span>Lines</span><select aria-label="Speed line kind" value={lines} onChange={(e) => setLines(e.target.value as 'focus' | 'side')}><option value="focus">Toward the middle</option><option value="side">Sideways</option></select></label>
        <p className="hint">Select a panel first to fill it.</p>
      </>}
      {kind === 'tone' && <>
        <label className="field"><span>Dot spacing</span><input type="number" aria-label="Dot spacing" min={4} max={40} value={tone.spacing} onChange={(e) => setTone({ ...tone, spacing: Math.min(40, Math.max(4, Number(e.target.value) || 10)) })} /></label>
        <label className="check"><input type="checkbox" checked={tone.fade} onChange={(e) => setTone({ ...tone, fade: e.target.checked })} />Fade downward</label>
        <p className="hint">Select a shape first to cover its box.</p>
      </>}
      {kind === 'product' && <>
        <label className="field"><span>Product</span><select aria-label="Product" value={product} onChange={(e) => setProduct(e.target.value as Product)}>{PRODUCTS.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
        <p className="hint">Select a picture first to place it on the product.</p>
      </>}
      {kind === 'lesson' && <label className="field"><span>Lesson</span><select aria-label="Lesson" value={lesson} onChange={(e) => setLesson(e.target.value)}>{Object.keys(LESSONS).map((n) => <option key={n} value={n}>{n}</option>)}</select></label>}
      {kind === 'arc' && (['r', 'from', 'to'] as const).map((k) => (
        <label className="field" key={k}><span>{k === 'r' ? 'Radius' : k === 'from' ? 'From angle' : 'To angle'}</span><input type="number" aria-label={k === 'r' ? 'Radius' : k === 'from' ? 'From angle' : 'To angle'} value={arc[k]} onChange={(e) => setArc({ ...arc, [k]: Number(e.target.value) })} /></label>
      ))}
      {kind === 'shape' && <>
        <p className="hint">Select something on the board first.</p>
        <label className="field"><span>Offset distance</span><input type="number" aria-label="Offset distance" value={gap} onChange={(e) => setGap(Number(e.target.value))} /></label>
        <div className="btn-row">
          <button type="button" className="btn" onClick={done(() => offsetSelected(gap))}>Offset shape</button>
          <button type="button" className="btn" onClick={done(outlineStroke)}>Turn stroke into shape</button>
          <button type="button" className="btn" onClick={done(addMeasurement)}>Add measurements</button>
        </div>
      </>}
      {kind === 'frames' && <>
        <label className="field"><span>Footer text</span><input aria-label="Footer text" value={footer} onChange={(e) => setFooter(e.target.value)} /></label>
        <label className="check"><input type="checkbox" checked={numbers} onChange={(e) => setNumbers(e.target.checked)} />Page numbers</label>
        <div className="btn-row">
          <button type="button" className="btn" onClick={done(() => applyFooter(footer, numbers))}>Apply to every frame</button>
          <button type="button" className="btn" onClick={done(masterFromSelection)}>Repeat selection on every frame</button>
        </div>
      </>}
      {kind !== 'shape' && kind !== 'frames' && <button type="button" className="btn primary block" onClick={insert}>Add to board</button>}
    </Dialog>
  );
}
