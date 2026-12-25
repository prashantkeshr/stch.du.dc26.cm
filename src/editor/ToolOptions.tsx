// The active tool's settings sit on the canvas, so brushes and erasers are reachable on any screen.
import { Eraser, Trash2 } from 'lucide-react';
import { SYMMETRIES, type Symmetry } from '../model/symmetry';
import { viewCenter } from './Canvas';
import * as cmd from '../store/commands';
import { useEditor } from '../store/editor';
import { toast } from '../ui/controls';
import { BrushPicker } from './BrushPicker';
import { SWATCHES } from './Overlays';

function Range({ label, value, min, max, step = 1, show, onChange }: { label: string; value: number; min: number; max: number; step?: number; show?: string; onChange: (v: number) => void }) {
  return (
    <label className="opt-range">
      <span>{label}</span>
      <input type="range" aria-label={label} min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} />
      <output>{show ?? value}</output>
    </label>
  );
}

export function ToolOptions() {
  const tool = useEditor((s) => s.tool);
  const pen = useEditor((s) => s.pen);
  const prefs = useEditor((s) => s.prefs);
  const setPen = useEditor((s) => s.setPen);
  const setPrefs = useEditor((s) => s.setPrefs);
  if (tool !== 'pencil' && tool !== 'highlighter' && tool !== 'eraser' && tool !== 'bucket') return null;
  const opacity = pen.opacity ?? 1;

  const clear = () => {
    const s = useEditor.getState();
    const strokes = Object.values(s.page().objects).filter((o) => o.type === 'path' && !o.locked).map((o) => o.id);
    if (!strokes.length) return toast('There are no drawn strokes on this page.');
    s.commit((p) => cmd.remove(p, strokes));
    toast('Drawing cleared. Undo brings it back.');
  };

  return (
    <div className="tool-options" role="toolbar" aria-label="Tool options" onPointerDown={(e) => e.stopPropagation()}>
      {tool === 'bucket' ? (
        <div className="swatches" role="group" aria-label="Fill colour">
          {SWATCHES.slice(0, 8).map((c) => (
            <button key={c} type="button" className={`swatch${pen.color === c ? ' on' : ''}`} style={{ background: c }} aria-label={`Fill with ${c}`} onClick={() => setPen({ color: c })} />
          ))}
          <input type="color" className="swatch custom" aria-label="Any fill colour" value={pen.color} onChange={(e) => setPen({ color: e.target.value })} />
        </div>
      ) : tool === 'eraser' ? (
        <>
          <div className="seg" role="group" aria-label="Eraser type">
            <button type="button" aria-pressed={!prefs.erasePart} onClick={() => setPrefs({ erasePart: false })}><Eraser size={14} aria-hidden /> Whole item</button>
            <button type="button" aria-pressed={!!prefs.erasePart} onClick={() => setPrefs({ erasePart: true })}>Part of a stroke</button>
          </div>
          <Range label="Size" min={6} max={80} value={prefs.eraserSize ?? 20} onChange={(eraserSize) => setPrefs({ eraserSize })} />
          <button type="button" className="btn" onClick={clear}><Trash2 size={14} aria-hidden /> Clear drawing</button>
        </>
      ) : (
        <>
          {tool === 'pencil' && (
            <BrushPicker value={pen.brush} onChange={(brush) => setPen({ brush })} />
          )}
          {tool === 'pencil' && (
            <div className="swatches" role="group" aria-label="Ink colour">
              {SWATCHES.slice(0, 8).map((c) => (
                <button key={c} type="button" className={`swatch${pen.color === c ? ' on' : ''}`} style={{ background: c }} aria-label={`Ink ${c}`} onClick={() => setPen({ color: c })} />
              ))}
              <input type="color" className="swatch custom" aria-label="Any ink colour" value={pen.color} onChange={(e) => setPen({ color: e.target.value })} />
            </div>
          )}
          <Range label="Thickness" min={1} max={32} value={pen.width} onChange={(width) => setPen({ width })} />
          {tool === 'pencil' && (
            <>
              <select aria-label="Symmetry" value={pen.symmetry ?? 'off'} onChange={(e) => setPen({ symmetry: e.target.value as Symmetry, axis: viewCenter() })}>
                {SYMMETRIES.map(([v, label]) => <option key={v} value={v}>{label}</option>)}
              </select>
              <select aria-label="Saved brushes" value="" onChange={(e) => {
                const saved = pen.saved ?? [];
                if (e.target.value === '+') setPen({ saved: [...saved, { name: `${pen.brush} ${pen.width}px ${saved.length + 1}`, brush: pen.brush, color: pen.color, width: pen.width, opacity, smoothing: pen.smoothing }].slice(-12) });
                else if (e.target.value === '-') setPen({ saved: [] });
                else { const { name: _, ...look } = saved[Number(e.target.value)]; setPen(look); }
              }}>
                <option value="">My brushes</option>
                {(pen.saved ?? []).map((b, i) => <option key={b.name} value={i}>{b.name}</option>)}
                <option value="+">Save this brush</option>
                {!!pen.saved?.length && <option value="-">Forget saved brushes</option>}
              </select>
            </>
          )}
          {tool === 'pencil' && <Range label="Strength" min={0.1} max={1} step={0.05} value={opacity} show={`${Math.round(opacity * 100)}%`} onChange={(v) => setPen({ opacity: v })} />}
        </>
      )}
    </div>
  );
}
