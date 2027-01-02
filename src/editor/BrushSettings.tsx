// The paint brush's settings, with a test stroke that redraws as they change.
import { useEffect, useRef, useState } from 'react';
import { savedTips } from '../model/brushes';
import { CURVES, mixPigment, type Curve, type Engine } from '../model/brushEngine';
import { useEditor } from '../store/editor';
import { Dialog, fail, toast } from '../ui/controls';
import { brushStroke, engineFor } from './brushStroke';
import { addTips } from './tips';

const SLIDERS: [keyof Engine & ('flow' | 'spacing' | 'sizeJitter' | 'angleJitter' | 'colorJitter' | 'scatter' | 'grain'), string, number, number][] = [
  ['flow', 'Flow', 5, 100], ['spacing', 'Spacing', 4, 150], ['sizeJitter', 'Size variation', 0, 100], ['angleJitter', 'Angle variation', 0, 100],
  ['colorJitter', 'Colour variation', 0, 100], ['scatter', 'Scatter', 0, 100], ['grain', 'Paper grain', 0, 100],
];
const CURVE_NAMES: Record<Curve, string> = { off: 'No effect', even: 'Even', soft: 'Soft', firm: 'Firm' };

export function BrushSettings({ onClose }: { onClose: () => void }) {
  const prefs = useEditor((s) => s.prefs);
  const pen = useEditor((s) => s.pen);
  const setPrefs = useEditor((s) => s.setPrefs);
  const view = useRef<HTMLCanvasElement>(null);
  const [tips, setTips] = useState(savedTips);
  const [name, setName] = useState('');
  const [pair, setPair] = useState([pen.color.slice(0, 7), '#f5dc14']);
  const [share, setShare] = useState(50);
  const mixed = mixPigment(pair[0], pair[1], share / 100);
  const own = prefs.paintEngine ?? {};
  const media = prefs.paintMedia ?? 'plain';
  const engine = engineFor(media, own);
  const set = (patch: Partial<Engine>) => setPrefs({ paintEngine: { ...own, ...patch } });
  const brush = prefs.paintBrush ?? 'round';

  useEffect(() => {
    const c = view.current!, ctx = c.getContext('2d')!;
    const stroke = brushStroke({ width: c.width, height: c.height, color: pen.color, media, engine, hardness: (prefs.paintHardness ?? 60) / 100, tip: brush.startsWith('tip:') ? brush.slice(4) : '', seed: 5 });
    const step = Math.max(1, (engine.spacing / 100) * 18);
    // pressure rises and falls along the test stroke, as a hand would
    for (let x = 30; x <= c.width - 30; x += step) {
      const t = (x - 30) / (c.width - 60);
      stroke.dab(x, c.height / 2 + Math.sin(t * Math.PI * 2) * 30, 18, 0.15 + 0.85 * Math.sin(t * Math.PI));
    }
    ctx.clearRect(0, 0, c.width, c.height);
    ctx.drawImage(stroke.result(), 0, 0);
  });

  return (
    <Dialog title="Brush settings" onClose={onClose} wide>
      <canvas ref={view} className="brush-test" width={520} height={130} aria-label="Test stroke" style={{ width: '100%', background: '#ffffff', borderRadius: 8 }} />
      <div className="grid-2 brush-grid">
        {SLIDERS.map(([k, label, min, max]) => (
          <label key={k} className="field"><span>{label}</span><input type="range" aria-label={label} min={min} max={max} value={engine[k]} onChange={(e) => set({ [k]: Number(e.target.value) })} /></label>
        ))}
        {([['sizeCurve', 'Pressure on size'], ['opacityCurve', 'Pressure on opacity'], ['flowCurve', 'Pressure on flow']] as const).map(([k, label]) => (
          <label key={k} className="field"><span>{label}</span>
            <select aria-label={label} value={engine[k]} onChange={(e) => set({ [k]: e.target.value as Curve })}>{CURVES.map((v) => <option key={v} value={v}>{CURVE_NAMES[v]}</option>)}</select>
          </label>
        ))}
        <label className="field"><span>Second tip</span>
          <select aria-label="Second tip" value={engine.dual} onChange={(e) => set({ dual: e.target.value })}>
            <option value="">None</option>
            {tips.map((t) => <option key={t.name} value={t.name}>{t.name}</option>)}
          </select>
        </label>
      </div>
      <p className="hint">The pencil brushes in the brush list take the medium, grain and second tip; the other settings shape round and picture tips.</p>
      <label className="field"><span>Import a tip (picture, .abr or Procreate)</span>
        <input type="file" aria-label="Import a brush tip" accept="image/*,.abr,.brush,.brushset" onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (file) void addTips(file).then(({ all, added, kept }) => {
            setTips(all);
            setPrefs({ paintBrush: `tip:${added}` });
            if (!kept) toast('The new tip works now, but there is no room to keep it for next time.');
          }).catch(fail);
        }} />
      </label>
      <div className="btn-row wrap-row">
        <input aria-label="Brush name" placeholder="Brush name" value={name} onChange={(e) => setName(e.target.value)} />
        <button type="button" className="btn" disabled={!name.trim()} onClick={() => {
          const saved = { name: name.trim().slice(0, 30), media, brush, size: prefs.paintSize ?? 24, hardness: prefs.paintHardness ?? 60, engine: own };
          setPrefs({ paintPresets: [...(prefs.paintPresets ?? []).filter((p) => p.name !== saved.name), saved].slice(-20) });
          setName('');
        }}>Save brush</button>
        <button type="button" className="btn" onClick={() => setPrefs({ paintEngine: {} })}>Reset settings</button>
      </div>
      <div className="btn-row wrap-row" role="group" aria-label="Colour mixer">
        <span>Colour mixer</span>
        <input type="color" aria-label="First colour to mix" value={pair[0]} onChange={(e) => setPair([e.target.value, pair[1]])} />
        <input type="color" aria-label="Second colour to mix" value={pair[1]} onChange={(e) => setPair([pair[0], e.target.value])} />
        <input type="range" aria-label="Share of the second colour" min={0} max={100} value={share} onChange={(e) => setShare(Number(e.target.value))} />
        <span role="img" aria-label={`Mixed colour ${mixed}`} style={{ background: mixed, width: 28, height: 28, borderRadius: 6 }} />
        <button type="button" className="btn" onClick={() => useEditor.getState().setPen({ color: mixed })}>Paint with this</button>
      </div>
      {!!prefs.paintPresets?.length && (
        <div className="btn-row" role="group" aria-label="Saved brushes">
          {prefs.paintPresets.map((p) => <button key={p.name} type="button" className="btn" onClick={() => setPrefs({ paintMedia: p.media, paintBrush: p.brush, paintSize: p.size, paintHardness: p.hardness, paintEngine: p.engine })}>{p.name}</button>)}
        </div>
      )}
    </Dialog>
  );
}
