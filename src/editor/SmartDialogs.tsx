// Text to diagram and colour suggestions. Both work entirely in the browser.
import { useState } from 'react';
import { diagramFromText } from '../model/fromText';
import { harmonies } from '../model/palette';
import * as cmd from '../store/commands';
import { useEditor } from '../store/editor';
import { Dialog, toast } from '../ui/controls';
import { viewCenter } from './Canvas';

export function TextDiagramDialog({ onClose }: { onClose: () => void }) {
  const [source, setSource] = useState('');
  const make = () => {
    const s = useEditor.getState();
    const centre = viewCenter();
    const made = diagramFromText(s.page(), source, { x: Math.round(centre.x - 80), y: Math.round(centre.y - 150) });
    if (!made) return toast('Type a few lines first.');
    s.commit(() => made.page);
    s.setTool('select');
    s.select(made.ids);
    onClose();
  };
  return (
    <Dialog title="Diagram from text" onClose={onClose}>
      <p className="hint">Use arrows for a flowchart (<code>Order -&gt; Pay: card</code>), or indent lines for a mind map.</p>
      <textarea aria-label="Diagram text" className="source" rows={10} autoFocus value={source} onChange={(e) => setSource(e.target.value)}
        placeholder={'Start -> Check\nCheck -> Ship: yes\nCheck -> Start: no'} />
      <button type="button" className="btn primary block" onClick={make}>Make diagram</button>
    </Dialog>
  );
}

export function ColourIdeasDialog({ onClose }: { onClose: () => void }) {
  const [base, setBase] = useState(() => {
    const s = useEditor.getState();
    const fill = s.page().objects[s.selection[0]]?.fill;
    return fill && /^#[0-9a-f]{6}$/i.test(fill) ? fill : '#2f4fe0';
  });
  const apply = (colors: string[]) => {
    const s = useEditor.getState();
    if (!s.selection.length) return toast('Select the shapes to colour first.');
    // The colours are dealt out across the selection, left to right.
    const page = s.page();
    const order = [...s.selection].sort((a, b) => page.objects[a].x - page.objects[b].x || page.objects[a].y - page.objects[b].y);
    s.commit((p) => order.reduce((q, id, i) => cmd.patch(q, [id], (o) => (o.fill ? { fill: colors[i % colors.length], gradient: undefined } : {})), p));
    onClose();
  };
  return (
    <Dialog title="Colour ideas" onClose={onClose}>
      <label className="field"><span>Start from</span><input type="color" value={base} onChange={(e) => setBase(e.target.value)} /></label>
      {harmonies(base).map((set) => (
        <div className="scheme" key={set.name}>
          <span>{set.name}</span>
          <div>{set.colors.map((c, i) => <i key={i} style={{ background: c }} title={c} />)}</div>
          <button type="button" className="btn" aria-label={`Apply ${set.name}`} onClick={() => apply(set.colors)}>Apply</button>
        </div>
      ))}
    </Dialog>
  );
}
