import { cleanPack, currentLang } from '../model/packs';
import { download } from '../export/exporter';
import type { Ui } from '../ui/custom';
import { Dialog, fail, toast } from '../ui/controls';

const ACCENTS = ['#c0164a', '#2f4fe0', '#1f7a53', '#8b3fd9', '#c25a00', '#0f7c8f', '#444a5c'];

const stored = (key: string): unknown[] => {
  try { const v: unknown = JSON.parse(localStorage.getItem(key) ?? '[]'); return Array.isArray(v) ? v : []; } catch { return []; }
};
function savePack() {
  const pack = cleanPack({ app: 'dhurta-sketch-pack', brushes: stored('dsketch:brushes'), colours: stored('dsketch:swatches'), actions: stored('dsketch:actions') });
  download(new Blob([JSON.stringify(pack)], { type: 'application/json' }), 'dhurta-sketch-pack.json');
}
/** Adds what a pack holds to what is already here; a name already present is kept as it is. */
async function addPack(file: File) {
  if (file.size > 1_000_000) throw new Error('That file is too large to be a pack.');
  const pack = cleanPack(JSON.parse(await file.text()));
  if (!pack) throw new Error('That is not a Dhurta Sketch add-on pack.');
  const merge = (key: string, more: unknown[], id: (x: unknown) => string) => {
    const have = stored(key), seen = new Set(have.map(id));
    localStorage.setItem(key, JSON.stringify([...have, ...more.filter((x) => !seen.has(id(x)))].slice(0, 40)));
  };
  const name = (x: unknown) => String((x as { name?: string } | null)?.name);
  merge('dsketch:brushes', pack.brushes, name);
  merge('dsketch:swatches', pack.colours, String);
  merge('dsketch:actions', pack.actions, name);
  toast(`Added ${pack.brushes.length} brushes, ${pack.colours.length} colours and ${pack.actions.length} actions.`);
}

export function CustomiseDialog({ ui, onChange, onStep, tools, commands, layout, onClose }: {
  ui: Ui; onChange: (ui: Ui) => void; onStep: (id: string, by: -1 | 1) => void; tools: [string, string][]; commands: string[];
  layout: NonNullable<Ui['layout']>; onClose: () => void;
}) {
  const hidden = new Set(ui.hidden ?? []);
  return (
    <Dialog title="Customise" onClose={onClose}>
      <h3 className="check-head">Accent colour</h3>
      <div className="btn-row">
        {ACCENTS.map((c) => <button key={c} type="button" className={`swatch${ui.accent === c ? ' on' : ''}`} style={{ background: c }} aria-label={`Accent ${c}`} onClick={() => onChange({ ...ui, accent: c })} />)}
        <input type="color" className="swatch custom" aria-label="Any accent colour" value={ui.accent ?? ACCENTS[0]} onChange={(e) => onChange({ ...ui, accent: e.target.value })} />
        <button type="button" className="btn" onClick={() => onChange({ ...ui, accent: undefined })}>Standard</button>
      </div>
      <h3 className="check-head">Seeing and reaching</h3>
      <label className="check"><input type="checkbox" checked={ui.contrast === 'high'} onChange={(e) => onChange({ ...ui, contrast: e.target.checked ? 'high' : undefined })} />High contrast</label>
      <label className="field">
        <span>Language / भाषा</span>
        <select aria-label="Language" value={currentLang()} onChange={(e) => { localStorage.setItem('dsketch:lang', e.target.value); location.reload(); }}>
          <option value="en">English</option><option value="hi">हिन्दी (menus and tools)</option>
        </select>
      </label>
      <div className="btn-row">
        <button type="button" className="btn" onClick={savePack}>Save my add-on pack</button>
        <label className="btn file-btn">Add a pack<input type="file" accept=".json" className="sr-only" aria-label="Add-on pack file" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void addPack(f).catch(fail); }} /></label>
      </div>
      <p className="hint">A pack holds brushes, colours and actions. It is data only and cannot run anything.</p>
      <label className="field">
        <span>Words and buttons</span>
        <select aria-label="Words and buttons size" value={ui.size ?? ''} onChange={(e) => onChange({ ...ui, size: (e.target.value || undefined) as Ui['size'] })}>
          <option value="">Standard</option>
          <option value="large">Large</option>
          <option value="larger">Larger</option>
        </select>
      </label>
      <h3 className="check-head">Layout</h3>
      <label className="check"><input type="checkbox" checked={ui.side === 'right'} onChange={(e) => onChange({ ...ui, side: e.target.checked ? 'right' : undefined })} />Toolbar on the right (for left-handed drawing)</label>
      <div className="btn-row">
        <button type="button" className="btn" onClick={() => { onChange({ ...ui, layout }); toast('This panel layout will open next time.'); }}>Keep this panel layout</button>
        <button type="button" className="btn" disabled={!ui.layout} onClick={() => onChange({ ...ui, layout: undefined })}>Forget it</button>
      </div>
      <label className="check"><input type="checkbox" checked={!!ui.steady} onChange={(e) => onChange({ ...ui, steady: e.target.checked || undefined })} />Keep panels showing while I draw</label>
      <h3 className="check-head">Tools on the toolbar</h3>
      <label className="field">
        <span>Columns</span>
        <select aria-label="Toolbar columns" value={ui.columns ?? ''} onChange={(e) => onChange({ ...ui, columns: (Number(e.target.value) || undefined) as Ui['columns'] })}>
          <option value="">Automatic</option>
          <option value="1">1</option>
          <option value="2">2</option>
          <option value="3">3</option>
          <option value="4">4</option>
        </select>
      </label>
      <p className="hint">Tick the tools you want. The arrows change their order; with a mouse you can also drag a tool on the toolbar onto another.</p>
      <div className="tool-checks">
        {tools.map(([id, label], i) => (
          <div key={id} className="tool-row">
            <label className="check">
              <input type="checkbox" checked={!hidden.has(id)} disabled={id === 'select'} onChange={(e) => onChange({ ...ui, hidden: e.target.checked ? [...hidden].filter((t) => t !== id) : [...hidden, id] })} />
              {label}
            </label>
            <button type="button" className="btn" aria-label={`Move ${label} up`} disabled={i === 0} onClick={() => onStep(id, -1)}>↑</button>
            <button type="button" className="btn" aria-label={`Move ${label} down`} disabled={i === tools.length - 1} onClick={() => onStep(id, 1)}>↓</button>
          </div>
        ))}
      </div>
      <button type="button" className="btn" disabled={!ui.bar && !ui.hidden && !ui.columns} onClick={() => onChange({ ...ui, bar: undefined, hidden: undefined, columns: undefined })}>Put the toolbar back as it was</button>
      <h3 className="check-head">Quick keys</h3>
      {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((n) => (
        <label className="field" key={n}>
          <span>Alt + {n}</span>
          <select aria-label={`Alt ${n} command`} value={ui.quick?.[n] ?? ''} onChange={(e) => onChange({ ...ui, quick: { ...ui.quick, [n]: e.target.value } })}>
            <option value="">Nothing</option>
            {commands.map((c, i) => <option key={`${c}-${i}`} value={c}>{c}</option>)}
          </select>
        </label>
      ))}
    </Dialog>
  );
}
