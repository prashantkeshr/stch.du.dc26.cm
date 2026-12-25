// Charts from data, and a small brand kit kept on this device.
import { useState } from 'react';
import { pairFonts } from '../model/advice';
import { chartObjects, CHARTS, CHART_COLOURS, parseData, type ChartKind } from '../model/chart';
import { FONTS } from '../model/factory';
import * as cmd from '../store/commands';
import { useEditor } from '../store/editor';
import { Dialog, fail, toast } from '../ui/controls';
import { viewCenter } from './Canvas';

export interface Brand { colours: string[]; heading: string; body: string; logo?: string }
const KEY = 'dsketch:brand';
export const loadBrand = (): Brand => {
  const d: Brand = { colours: CHART_COLOURS.slice(0, 5), heading: FONTS[2], body: FONTS[0] };
  try { return { ...d, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }; } catch { return d; }
};

export function ChartDialog({ onClose }: { onClose: () => void }) {
  const [text, setText] = useState('Jan, 12\nFeb, 19\nMar, 15\nApr, 24');
  const [kind, setKind] = useState<ChartKind>('column');
  const rows = parseData(text);

  const add = () => {
    const c = viewCenter();
    const made = chartObjects(rows, kind, { x: c.x - 220, y: c.y - 150, width: 440, height: 300 }, loadBrand().colours);
    const s = useEditor.getState();
    let id: string | null = null;
    s.commit((p) => {
      const grouped = cmd.group(made.reduce((next, o) => cmd.addObj(next, o), p), made.map((o) => o.id));
      id = grouped.id;
      return id ? cmd.patch(grouped.page, [id], () => ({ name: 'Chart' })) : grouped.page;
    });
    s.setTool('select');
    s.select(id ? [id] : made.map((o) => o.id));
    onClose();
  };

  return (
    <Dialog title="Chart from data" onClose={onClose}>
      <label className="field">
        <span>Type</span>
        <select aria-label="Chart type" value={kind} onChange={(e) => setKind(e.target.value as ChartKind)}>
          {CHARTS.map(([v, label]) => <option key={v} value={v}>{label}</option>)}
        </select>
      </label>
      <textarea className="data-box" aria-label="Chart data" rows={8} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.stopPropagation()} />
      <p className="hint">One row each: a label, a comma, a number. Pasting two spreadsheet columns works too.</p>
      <button type="button" className="btn primary block" disabled={!rows.length} onClick={add}>Add chart with {rows.length} {rows.length === 1 ? 'row' : 'rows'}</button>
    </Dialog>
  );
}

export function BrandDialog({ onClose, onLogo }: { onClose: () => void; onLogo: (file: Blob) => Promise<unknown> }) {
  const [brand, setBrand] = useState(loadBrand);
  const save = (next: Brand) => {
    try { localStorage.setItem(KEY, JSON.stringify(next)); setBrand(next); } catch { fail(new Error('That logo is too large to keep. Use a smaller file.')); }
  };
  const readLogo = (file?: File) => {
    if (!file) return;
    if (file.size > 700_000) return fail(new Error('Use a logo file under 700 KB.'));
    const reader = new FileReader();
    reader.onload = () => save({ ...brand, logo: String(reader.result) });
    reader.readAsDataURL(file);
  };
  const colourSelection = (color: string) => {
    const s = useEditor.getState();
    if (!s.selection.length) { s.setPen({ color }); return toast('Pencil colour set.'); }
    s.commit((p) => cmd.patch(p, s.selection, () => ({ fill: color, fillToken: undefined, gradient: undefined })));
  };
  const font = (label: string, value: string, key: 'heading' | 'body') => (
    <label className="field">
      <span>{label}</span>
      <select aria-label={`${label} font`} value={value} onChange={(e) => save({ ...brand, [key]: e.target.value })}>
        {FONTS.map((f) => <option key={f} value={f}>{f.replace(' Variable', '')}</option>)}
      </select>
    </label>
  );

  return (
    <Dialog title="Brand kit" onClose={onClose}>
      <h3 className="check-head">Colours</h3>
      <div className="btn-row">
        {brand.colours.map((c, i) => (
          <span key={i} className="brand-colour">
            <button type="button" className="swatch" style={{ background: c }} aria-label={`Use brand colour ${c}`} onClick={() => colourSelection(c)} />
            <input type="color" aria-label={`Brand colour ${i + 1}`} value={c} onChange={(e) => save({ ...brand, colours: brand.colours.map((x, k) => (k === i ? e.target.value : x)) })} />
          </span>
        ))}
        {brand.colours.length < 8 && <button type="button" className="btn" onClick={() => save({ ...brand, colours: [...brand.colours, '#888888'] })}>Add colour</button>}
      </div>
      <p className="hint">Click a swatch to colour what is selected. New charts use these colours.</p>
      <h3 className="check-head">Fonts</h3>
      {font('Heading', brand.heading, 'heading')}
      {font('Body', brand.body, 'body')}
      <button type="button" className="btn" onClick={() => { useEditor.getState().commit((p) => pairFonts(p, brand.heading, brand.body)); toast('Brand fonts applied to this page.'); }}>Apply fonts to this page</button>
      <h3 className="check-head">Logo</h3>
      {brand.logo && <img className="brand-logo" src={brand.logo} alt="Your logo" />}
      <div className="btn-row">
        <label className="btn file-btn">Choose logo<input type="file" accept="image/*" aria-label="Logo file" onChange={(e) => readLogo(e.target.files?.[0])} /></label>
        <button type="button" className="btn" disabled={!brand.logo} onClick={() => void fetch(brand.logo!).then((r) => r.blob()).then(onLogo).then(onClose, fail)}>Put logo on the page</button>
      </div>
    </Dialog>
  );
}

export const FORMATS: [string, number, number][] = [['Square post', 1080, 1080], ['Story', 1080, 1920], ['Portrait post', 1080, 1350], ['Wide slide', 1920, 1080], ['Video cover', 1280, 720], ['Banner', 1500, 500], ['A4 page', 794, 1123]];
