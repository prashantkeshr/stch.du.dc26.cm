// Icons arrive as editable shapes; stickers as ordinary shapes with words.
import * as lucide from 'lucide-react';
import { useMemo, useState } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { placeShape, type SavedShape } from '../model/boards';
import { STICKERS, stickerObject } from '../model/stickers';
import * as cmd from '../store/commands';
import { insertSvgShapes, useEditor } from '../store/editor';
import { Dialog, fail } from '../ui/controls';
import { viewCenter } from './Canvas';

const ICONS = Object.entries(lucide.icons) as [string, lucide.LucideIcon][];
const words = (name: string) => name.replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase();

/** The icon's own drawing as SVG text, in a fixed dark ink. */
function markup(Icon: lucide.LucideIcon): string {
  const host = document.createElement('div');
  const root = createRoot(host);
  flushSync(() => root.render(<Icon size={96} color="#1c1d21" strokeWidth={1.75} />));
  const out = host.innerHTML;
  root.unmount();
  return out;
}

export default function IconDialog({ onClose }: { onClose: () => void }) {
  const [query, setQuery] = useState('');
  const found = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (q ? ICONS.filter(([n]) => words(n).includes(q)) : ICONS).slice(0, 120);
  }, [query]);

  const icon = (name: string, Icon: lucide.LucideIcon) => {
    onClose();
    // After the dialog has closed, so the new shape keeps the selection.
    setTimeout(() => {
      try { insertSvgShapes(markup(Icon), viewCenter()); useEditor.getState().setTool('select'); } catch (e) { fail(new Error(`${words(name)} could not be added.`)); console.warn(e); }
    });
  };
  const sticker = (i: number) => {
    const c = viewCenter();
    const o = stickerObject(STICKERS[i], c.x, c.y);
    const s = useEditor.getState();
    s.commit((p) => cmd.addObj(p, o));
    s.setTool('select');
    s.select([o.id]);
    onClose();
  };

  const [mine, setMine] = useState<SavedShape[]>(() => { try { return JSON.parse(localStorage.getItem('dsketch:shapes') ?? '[]') as SavedShape[]; } catch { return []; } });
  const place = (item: SavedShape) => {
    const s = useEditor.getState();
    let ids: string[] = [];
    try {
      s.commit((p) => { const made = placeShape(p, item, viewCenter()); ids = made.ids; return made.page; });
      s.setTool('select');
      s.select(ids);
      onClose();
    } catch (e) { fail(e); }
  };
  const forget = () => { localStorage.removeItem('dsketch:shapes'); setMine([]); };

  return (
    <Dialog title="Icons and stickers" onClose={onClose} wide>
      {mine.length > 0 && (
        <div className="sticker-row" aria-label="My shapes">
          {mine.map((item, i) => <button key={i} type="button" className="btn" onClick={() => place(item)}>{item.name}</button>)}
          <button type="button" className="btn" onClick={forget}>Forget my shapes</button>
        </div>
      )}
      <div className="sticker-row">
        {STICKERS.map((s, i) => (
          <button key={s.id} type="button" style={{ background: s.fill, color: s.ink }} aria-label={`${s.label} sticker`} onClick={() => sticker(i)}>{s.label}</button>
        ))}
      </div>
      <input className="lib-search" type="search" autoFocus aria-label="Search icons" placeholder={`Search ${ICONS.length} icons`} value={query} onChange={(e) => setQuery(e.target.value)} />
      <div className="icon-grid">
        {found.map(([name, Icon]) => (
          <button key={name} type="button" title={words(name)} aria-label={`${words(name)} icon`} onClick={() => icon(name, Icon)}><Icon size={22} strokeWidth={1.7} aria-hidden /></button>
        ))}
      </div>
      {!found.length && <p className="hint">No icon matches that word.</p>}
    </Dialog>
  );
}
