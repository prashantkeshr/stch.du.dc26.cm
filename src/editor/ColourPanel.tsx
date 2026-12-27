// A colour picker with a hex box, sliders, opacity and swatches kept on this device.
import { ColorWheel } from '../ui/ColorWheel';
import { useState } from 'react';
import { hexToHsla, hslaToHex, parseHex } from '../model/colour';

const KEY = 'dsketch:swatches';
function saved(): string[] {
  try { const v: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]'); return Array.isArray(v) ? v.map((c) => parseHex(String(c))).filter((c): c is string => !!c).slice(0, 24) : []; }
  catch { return []; }
}

export function ColourPanel({ label, value, onChange }: { label: string; value: string | null; onChange: (c: string) => void }) {
  const [draft, setDraft] = useState(() => hexToHsla(value ?? '#c0164a'));
  const [text, setText] = useState(() => parseHex(value ?? '') ?? '#c0164a');
  const [mine, setMine] = useState(saved);
  const slide = (next: typeof draft) => { setDraft(next); setText(hslaToHex(next)); };
  const take = (hex: string) => { setDraft(hexToHsla(hex)); setText(hex); onChange(hex); };
  const keep = () => {
    const hex = parseHex(text);
    if (!hex) return;
    const next = [hex, ...mine.filter((c) => c !== hex)].slice(0, 24);
    setMine(next);
    localStorage.setItem(KEY, JSON.stringify(next));
  };
  return (
    <div className="colour-panel" role="group" aria-label={`${label} picker`}>
      <ColorWheel value={value ?? '#c0164a'} onPick={take} />
      <label className="field"><span>Hex</span>
        <input type="text" aria-label={`${label} hex`} value={text} spellCheck={false}
          onChange={(e) => { setText(e.target.value); const hex = parseHex(e.target.value); if (hex) setDraft(hexToHsla(hex)); }}
          onKeyDown={(e) => { const hex = parseHex(text); if (e.key === 'Enter' && hex) take(hex); }} />
      </label>
      {([['h', 'Hue', 360], ['s', 'Saturation', 100], ['l', 'Lightness', 100], ['a', 'Opacity', 100]] as const).map(([k, name, max]) => (
        <label className="slider" key={k}><span>{name} {Math.round(draft[k])}</span>
          <input type="range" aria-label={`${label} ${name.toLowerCase()}`} min={0} max={max} value={Math.round(draft[k])} onChange={(e) => slide({ ...draft, [k]: Number(e.target.value) })} />
        </label>
      ))}
      <div className="btn-row">
        <span className="chip" style={{ background: parseHex(text) ?? 'transparent' }} aria-hidden />
        <button type="button" className="btn primary" disabled={!parseHex(text)} onClick={() => take(parseHex(text)!)}>Use colour</button>
        <button type="button" className="btn" disabled={!parseHex(text)} onClick={keep}>Save swatch</button>
      </div>
      {mine.length > 0 && <div className="swatches">{mine.map((c) => <button key={c} type="button" className="swatch" style={{ background: c }} aria-label={`${label} saved ${c}`} title={c} onClick={() => take(c)} />)}</div>}
    </div>
  );
}
