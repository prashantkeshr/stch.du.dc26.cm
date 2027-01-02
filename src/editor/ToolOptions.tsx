// The active tool's settings sit on the canvas, so brushes and erasers are reachable on any screen.
import { viewCenter } from './Canvas';
import { Brush, Eraser, Highlighter, PaintBucket, Pencil, Trash2 } from 'lucide-react';
import { ToolRound } from './ToolRound';
import { createObj } from '../model/factory';
import { MARKS } from '../model/gradientInk';
import * as cmd from '../store/commands';
import { useEditor } from '../store/editor';
import { useState } from 'react';
import { createPortal } from 'react-dom';
import { MEDIA, type Media } from '../model/brushEngine';
import { savedTips } from '../model/brushes';
import { BrushSettings } from './BrushSettings';
import { BRUSHES } from '../model/stroke';
import { fail, toast } from '../ui/controls';
import { mergeDown, paintBelow } from './paintDrag';
import { InkPicker } from './InkPicker';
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

/** The tools whose panel folds away while drawing. The cut tool's stays: it holds what to do with the area just drawn. */
export const FOLDS = ['pencil', 'highlighter', 'eraser', 'bucket', 'paint'];
const LOOK: Record<string, [typeof Eraser, string]> = { pencil: [Pencil, 'pencil'], highlighter: [Highlighter, 'highlighter'], eraser: [Eraser, 'eraser'], bucket: [PaintBucket, 'fill'], paint: [Brush, 'paint'] };

export function ToolOptions() {
  const tool = useEditor((s) => s.tool);
  const pen = useEditor((s) => s.pen);
  const prefs = useEditor((s) => s.prefs);
  const setPen = useEditor((s) => s.setPen);
  const setPrefs = useEditor((s) => s.setPrefs);
  const [tuning, setTuning] = useState(false);
  const [more, setMore] = useState(false);
  const smear = prefs.paintMode === 'smudge' || prefs.paintMode === 'blend';
  const mergeable = useEditor((s) => (s.selection.length === 1 && paintBelow(s.page(), s.selection[0]) ? s.selection[0] : null));
  const folded = useEditor((s) => s.panelFolded);
  const edgeOut = useEditor((s) => Object.values(s.page().objects).some((o) => o.shape === 'ruler'));
  if (tool !== 'pencil' && tool !== 'highlighter' && tool !== 'eraser' && tool !== 'bucket' && tool !== 'cutter' && tool !== 'paint') return null;
  if (folded && tool !== 'cutter') {
    const [Icon, name] = LOOK[tool];
    const inked = tool === 'pencil' || tool === 'paint' || tool === 'bucket';
    return <ToolRound label={`Show ${name} options`} Icon={Icon} ink={inked ? (tool === 'pencil' && pen.ink ? `linear-gradient(90deg, ${pen.ink.join(', ')})` : pen.color) : undefined} onOpen={() => useEditor.setState({ panelFolded: false })} />;
  }
  const opacity = pen.opacity ?? 1;

  /** Starting places for the vanishing points, around what is on screen now. They can be dragged. */
  const vanishing = (count: number) => {
    const c = viewCenter(), { size, view } = useEditor.getState(), w = size.width / view.zoom, h = size.height / view.zoom;
    const at = [[[0, -0.15]], [[-0.45, -0.15], [0.45, -0.15]], [[-0.45, -0.2], [0.45, -0.2], [0, 0.45]]][count - 1];
    return at?.map(([x, y]) => ({ x: c.x + x * w, y: c.y + y * h }));
  };

  const rulers = () => { const p = useEditor.getState().page(); return p.order.filter((i) => p.objects[i].shape === 'ruler'); };
  const straightEdge = () => {
    const s = useEditor.getState(), out = rulers();
    if (out.length) return s.commit((p) => cmd.remove(p, out));
    const c = viewCenter(), width = Math.round(Math.min(600, Math.max(160, (s.size.width / s.view.zoom) * 0.75))), height = 56;
    const ruler = createObj('rect', { name: 'Ruler', shape: 'ruler', fill: '#fdf0c2', x: Math.round(c.x - width / 2), y: Math.round(c.y - height / 2), width, height });
    s.commit((p) => cmd.addObj(p, ruler));
    toast('Draw along the top edge. Drag the ruler itself to move it.');
  };
  const turnEdge = (by: number) => useEditor.getState().commit((p) => rulers().reduce((page, id) => cmd.patch(page, [id], (o) => ({ rotation: (o.rotation + by + 360) % 360 })), p));

  const clear = () => {
    const s = useEditor.getState();
    const strokes = Object.values(s.page().objects).filter((o) => o.type === 'path' && !o.locked).map((o) => o.id);
    if (!strokes.length) return toast('There are no drawn strokes on this page.');
    s.commit((p) => cmd.remove(p, strokes));
    toast('Drawing cleared. Undo brings it back.');
  };

  return (
    <div className="tool-options" role="toolbar" aria-label="Tool options" onPointerDown={(e) => e.stopPropagation()}>
      {tool === 'paint' ? (
        <>
          <div className="seg" role="group" aria-label="Paint tool">
            {([['brush', 'Brush'], ['erase', 'Erase'], ['smudge', 'Smudge'], ['blend', 'Blend'], ['hide', 'Hide'], ['reveal', 'Show again']] as const).map(([k, name]) => <button key={k} type="button" aria-pressed={(prefs.paintMode ?? 'brush') === k} onClick={() => setPrefs({ paintMode: k })}>{name}</button>)}
          </div>
          {(prefs.paintMode ?? 'brush') === 'brush' && (
            <div className="swatches" role="group" aria-label="Paint colour">
              {SWATCHES.slice(0, 8).map((c) => (
                <button key={c} type="button" className={`swatch${pen.color === c ? ' on' : ''}`} style={{ background: c }} aria-label={`Paint ${c}`} onClick={() => setPen({ color: c })} />
              ))}
              <input type="color" className="swatch custom" aria-label="Any paint colour" value={pen.color} onChange={(e) => setPen({ color: e.target.value })} />
            </div>
          )}
          {(prefs.paintMode ?? 'brush') === 'brush' && <InkPicker />}
          <Range label="Size" min={2} max={200} value={prefs.paintSize ?? 24} onChange={(paintSize) => setPrefs({ paintSize })} />
          <button type="button" className="btn paint-toggle" aria-expanded={more} onClick={() => setMore(!more)}>{more ? 'Fewer options' : 'More options'}</button>
          <div className={`paint-more${more ? ' open' : ''}`}>
          {['brush', 'erase'].includes(prefs.paintMode ?? 'brush') && (
            <label className="opt-range">
              <span>Medium</span>
              <select aria-label="Paint medium" value={prefs.paintMedia ?? 'plain'} onChange={(e) => setPrefs({ paintMedia: e.target.value as Media })}>
                {MEDIA.map(([v, name]) => <option key={v} value={v}>{name}</option>)}
              </select>
            </label>
          )}
          <label className="opt-range">
            <span>Brush</span>
            <select aria-label="Paint brush" value={smear && !prefs.paintBrush?.startsWith('tip:') ? 'round' : prefs.paintBrush ?? 'round'} onChange={(e) => setPrefs({ paintBrush: e.target.value })}>
              <option value="round">Soft round</option>
              {!smear && BRUSHES.map(([v, name]) => <option key={v} value={v}>{name}</option>)}
              {savedTips().map((t) => <option key={t.name} value={`tip:${t.name}`}>{t.name}</option>)}
            </select>
          </label>
          <Range label="Strength" min={5} max={100} value={prefs.paintStrength ?? 100} onChange={(paintStrength) => setPrefs({ paintStrength })} />
          <Range label="Hardness" min={0} max={100} value={prefs.paintHardness ?? 60} onChange={(paintHardness) => setPrefs({ paintHardness })} />
          <label className="check"><input type="checkbox" checked={!!prefs.paintLock} onChange={(e) => setPrefs({ paintLock: e.target.checked })} /> Lock transparent</label>
          <label className="check"><input type="checkbox" checked={!!prefs.paintPressure} onChange={(e) => setPrefs({ paintPressure: e.target.checked })} /> Pressure changes strength</label>
          <button type="button" className="btn" onClick={() => setTuning(true)}>Brush settings</button>
          {/* outside the canvas area, whose own canvas styles would reach the preview */}
          {tuning && createPortal(<BrushSettings onClose={() => setTuning(false)} />, document.body)}
          {mergeable && <button type="button" className="btn" onClick={() => mergeDown(mergeable).catch(fail)}>Merge down</button>}
          <button type="button" className="btn" aria-pressed={!!prefs.paintNew} onClick={() => setPrefs({ paintNew: !prefs.paintNew })}>New layer</button>
          </div>
        </>
      ) : tool === 'bucket' ? (
        <div className="swatches" role="group" aria-label="Fill colour">
          {SWATCHES.slice(0, 8).map((c) => (
            <button key={c} type="button" className={`swatch${pen.color === c ? ' on' : ''}`} style={{ background: c }} aria-label={`Fill with ${c}`} onClick={() => setPen({ color: c })} />
          ))}
          <input type="color" className="swatch custom" aria-label="Any fill colour" value={pen.color} onChange={(e) => setPen({ color: e.target.value })} />
        </div>
      ) : tool === 'cutter' ? (
        <>
          <div className="seg" role="group" aria-label="Cut shape">
            {([['free', 'Freehand'], ['rect', 'Box'], ['ellipse', 'Oval']] as const).map(([k, name]) => <button key={k} type="button" aria-pressed={(prefs.cutShape ?? 'free') === k} onClick={() => setPrefs({ cutShape: k })}>{name}</button>)}
          </div>
          <div className="seg" role="group" aria-label="What to do with the area">
            {([['erase', 'Erase it'], ['lift', 'Lift it out'], ['keep', 'Keep only it']] as const).map(([k, name]) => <button key={k} type="button" aria-pressed={(prefs.cutMode ?? 'erase') === k} onClick={() => setPrefs({ cutMode: k })}>{name}</button>)}
          </div>
        </>
      ) : tool === 'eraser' ? (
        <>
          <div className="seg" role="group" aria-label="Eraser type">
            <button type="button" aria-pressed={!prefs.erasePart} onClick={() => setPrefs({ erasePart: false })}><Eraser size={14} aria-hidden /> Whole item</button>
            <button type="button" aria-pressed={!!prefs.erasePart} onClick={() => setPrefs({ erasePart: true })}>Just the part rubbed</button>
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
          {tool === 'highlighter' && (
            <div className="swatches" role="group" aria-label="Highlighter colour">
              {MARKS.map(([name, c]) => (
                <button key={c} type="button" className={`swatch${!pen.markInk && (pen.markColor ?? MARKS[0][1]) === c ? ' on' : ''}`} style={{ background: c }} aria-label={`Highlight in ${name}`} onClick={() => setPen({ markColor: c, markInk: undefined })} />
              ))}
              <input type="color" className="swatch custom" aria-label="Any highlighter colour" value={pen.markColor ?? MARKS[0][1]} onChange={(e) => setPen({ markColor: e.target.value, markInk: undefined })} />
            </div>
          )}
          <InkPicker key={tool} marker={tool === 'highlighter'} />
          <details className="aids">
            <summary className="btn" aria-label="Drawing aids">Aids{prefs.lockShape || prefs.seamless || prefs.vps?.length || prefs.iso || prefs.onion ? ' •' : ''}</summary>
            <div>
          <button type="button" className="btn" aria-pressed={edgeOut} title="A ruler to draw along. Drag its body to move it." onClick={straightEdge}>Straight edge</button>
          {edgeOut && <>
            <button type="button" className="btn" onClick={() => turnEdge(-15)}>Turn edge left</button>
            <button type="button" className="btn" onClick={() => turnEdge(15)}>Turn edge right</button>
          </>}
          <button type="button" className="btn" aria-pressed={!!prefs.onion} title="Shows the page before this one faintly, to draw the next frame of an animation" onClick={() => setPrefs({ onion: !prefs.onion })}>Onion skin</button>
          <button type="button" className="btn" aria-pressed={!!prefs.lockShape} title="Strokes stay inside the shape they start on" onClick={() => setPrefs({ lockShape: !prefs.lockShape })}>Stay inside shape</button>
          <button type="button" className="btn" aria-pressed={!!prefs.seamless} title="Inside a frame, what runs off one side comes back on the other" onClick={() => setPrefs({ seamless: !prefs.seamless })}>Repeating tile</button>
          <label className="field"><span>Perspective</span>
            <select value={prefs.fisheye ? 'fish' : prefs.iso ? 'iso' : prefs.vps?.length ?? 0} onChange={(e) => setPrefs({ iso: e.target.value === 'iso', fisheye: e.target.value === 'fish', vps: vanishing(Number(e.target.value) || 0) })}>
              <option value={0}>Off</option>
              <option value={1}>1 point</option>
              <option value={2}>2 points</option>
              <option value={3}>3 points</option>
              <option value="iso">Isometric</option>
              <option value="fish">Fisheye</option>
            </select>
          </label>
            </div>
          </details>
          <Range label="Thickness" min={1} max={32} value={pen.width} onChange={(width) => setPen({ width })} />
          {tool === 'pencil' && <Range label="Strength" min={0.1} max={1} step={0.05} value={opacity} show={`${Math.round(opacity * 100)}%`} onChange={(v) => setPen({ opacity: v })} />}
        </>
      )}
    </div>
  );
}
