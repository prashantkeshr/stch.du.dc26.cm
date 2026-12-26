import type { Ui } from '../ui/custom';
import { Dialog, toast } from '../ui/controls';

const ACCENTS = ['#c0164a', '#2f4fe0', '#1f7a53', '#8b3fd9', '#c25a00', '#0f7c8f', '#444a5c'];

export function CustomiseDialog({ ui, onChange, tools, commands, layout, onClose }: {
  ui: Ui; onChange: (ui: Ui) => void; tools: [string, string][]; commands: string[];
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
      <h3 className="check-head">Tools on the toolbar</h3>
      <div className="tool-checks">
        {tools.map(([id, label]) => (
          <label key={id} className="check">
            <input type="checkbox" checked={!hidden.has(id)} disabled={id === 'select'} onChange={(e) => onChange({ ...ui, hidden: e.target.checked ? [...hidden].filter((t) => t !== id) : [...hidden, id] })} />
            {label}
          </label>
        ))}
      </div>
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
