// Rainbow and gradient inks for the pen: ready mixes, a mix of one's own, and how far apart the colours sit.
import { useState } from 'react';
import { INKS } from '../model/gradientInk';
import { useEditor } from '../store/editor';

const band = (colors: string[]) => `linear-gradient(90deg, ${colors.join(', ')})`;

export function InkPicker({ marker = false }: { marker?: boolean }) {
  const pen = useEditor((s) => s.pen);
  const setPen = useEditor((s) => s.setPen);
  const [own, setOwn] = useState(['#e53935', '#fdd835', '#1e88e5']);
  const ink = marker ? pen.markInk : pen.ink;
  const use = (colors: string[]) => setPen(marker ? { markInk: colors, markColor: colors[0] } : { ink: colors, color: colors[0] });
  const on = (colors: string[]) => ink?.join() === colors.join();

  return (
    <details className="aids inks">
      <summary className="btn" aria-label="Rainbow and gradient inks"><span className="ink-dot" style={{ background: band(ink ?? INKS[0][1]) }} />{ink ? 'Gradient on' : 'Gradient'}</summary>
      <div>
        <div className="ink-grid">
          {INKS.map(([name, colors]) => (
            <button key={name} type="button" aria-pressed={on(colors)} onClick={() => use(colors)}><span style={{ background: band(colors) }} />{name}</button>
          ))}
        </div>
        <fieldset>
          <legend>Own mix</legend>
          {own.map((c, i) => <input key={i} type="color" className="mix-colour" aria-label={`Mix colour ${i + 1}`} value={c} onChange={(e) => { const next = own.map((v, j) => (j === i ? e.target.value : v)); setOwn(next); use(next); }} />)}
          <button type="button" className="btn" onClick={() => use(own)}>Use mix</button>
        </fieldset>
        <label className="opt-range">
          <span>Spread</span>
          <input type="range" aria-label="Colour spread" min={60} max={800} step={20} value={pen.inkSpread ?? 260} onChange={(e) => setPen({ inkSpread: Number(e.target.value) })} />
        </label>
        {ink && <button type="button" className="btn" onClick={() => setPen(marker ? { markInk: undefined } : { color: pen.color })}>Plain colour</button>}
      </div>
    </details>
  );
}
