import { useEffect, useMemo, useRef, useState } from 'react';
import { parseCube } from '../model/cube';
import { BALANCE, cleanLook, CONTROLS, develop, histogram, NEUTRAL, type Develop, type NumberKey } from '../model/develop';
import { EFFECTS } from '../model/effects';
import { CurveEditor } from './CurveEditor';
import { useEditor } from '../store/editor';
import { db } from '../storage/db';
import { Dialog, fail, toast } from '../ui/controls';
import { replacePicture } from './imageActions';
import { latestOnly, run } from '../work/run';

async function load(assetId: string): Promise<HTMLImageElement> {
  const row = await db.assets.get(assetId);
  if (!row) throw new Error('The picture file is missing.');
  const url = URL.createObjectURL(row.blob);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return img;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Draws the picture no larger than `limit` on its long side, ready to be developed. */
function sized(canvas: HTMLCanvasElement, img: HTMLImageElement, limit: number) {
  const w = img.naturalWidth || 1024, h = img.naturalHeight || 1024;
  const k = Math.min(1, limit / Math.max(w, h));
  canvas.width = Math.max(1, Math.round(w * k));
  canvas.height = Math.max(1, Math.round(h * k));
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return { ctx, data: ctx.getImageData(0, 0, canvas.width, canvas.height) };
}

/** Developed straight away: for the small filter pictures. */
function paint(canvas: HTMLCanvasElement, img: HTMLImageElement, limit: number, settings: Develop) {
  const { ctx, data } = sized(canvas, img, limit);
  develop(data.data, canvas.width, canvas.height, settings);
  ctx.putImageData(data, 0, 0);
}

/** Developed in the background: for the preview and the saved picture. */
async function paintAway(canvas: HTMLCanvasElement, img: HTMLImageElement, limit: number, settings: Develop) {
  const { ctx, data } = sized(canvas, img, limit);
  const out = await run('develop', data.data, canvas.width, canvas.height, settings);
  data.data.set(out);
  ctx.putImageData(data, 0, 0);
}

const LOOKS: [string, Partial<Develop>][] = [
  ['Original', {}],
  ['Bright', { exposure: 0.3, shadows: 25 }],
  ['Punchy', { shadows: -35, highlights: 35, sharpen: 20 }],
  ['Matte', { black: 0, curves: { rgb: [{ x: 1, y: 34 }, { x: 128, y: 134 }] } }],
  ['Golden', { temperature: 45, exposure: 0.1, vignette: 25 }],
  ['Arctic', { temperature: -45, highlights: 15 }],
  ['Vintage', { effect: 'film', effectAmount: 80, grain: 25, vignette: 35 }],
  ...EFFECTS.map(([effect, name]): [string, Partial<Develop>] => [name, { effect }]),
];

const SAVED = 'dsketch:looks';
const MAP = ['#1d184a', '#c0164a', '#ffe1c8'];
function savedLooks(): [string, Partial<Develop>][] {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(SAVED) ?? '[]');
    return Array.isArray(v) ? v.slice(0, 24).map((l, i): [string, Partial<Develop>] => [String(l?.name || `Mine ${i + 1}`).slice(0, 30), cleanLook(l?.settings)]) : [];
  } catch { return []; }
}

function Thumb({ img, name, look, on, pick }: { img: HTMLImageElement; name: string; look: Partial<Develop>; on: boolean; pick: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => paint(ref.current!, img, 84, { ...NEUTRAL, ...look }), [img, look]);
  return (
    <button type="button" className={`look${on ? ' on' : ''}`} aria-pressed={on} onClick={pick}>
      <canvas ref={ref} aria-hidden />
      <span>{name}</span>
    </button>
  );
}

export function DevelopDialog({ id, onClose }: { id: string; onClose: () => void }) {
  const [settings, setSettings] = useState<Develop>(NEUTRAL);
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState<'filters' | 'light' | 'curves' | 'colour'>('filters');
  const [before, setBefore] = useState(false);
  const [mine, setMine] = useState(savedLooks);
  const [picked, setPicked] = useState('');
  const view = useRef<HTMLCanvasElement>(null);
  const [levels, setLevels] = useState<number[]>([]);
  const others = useEditor.getState().selection.filter((i) => i !== id && useEditor.getState().page().objects[i]?.type === 'image');

  // Adjustments stay editable: reopening starts again from the untouched picture.
  const source = useRef('');
  useEffect(() => {
    const { doc, page } = useEditor.getState();
    const o = page().objects[id];
    const kept = o.meta?.develop as { from: string; made: string; settings: Develop } | undefined;
    const reuse = kept && kept.made === o.assetId && doc.assets[kept.from];
    source.current = reuse ? kept.from : o.assetId!;
    if (reuse) setSettings({ ...NEUTRAL, ...kept.settings });
    load(source.current).then(setImg, (e) => { fail(e); onClose(); });
  }, [id, onClose]);
  const queue = useRef(latestOnly());
  useEffect(() => {
    if (!img) return;
    queue.current(async () => {
      // Drawn aside first, so the preview never shows the picture half done.
      const made = document.createElement('canvas');
      await paintAway(made, img, 640, before ? NEUTRAL : settings);
      const c = view.current;
      if (!c) return;
      c.width = made.width;
      c.height = made.height;
      const ctx = c.getContext('2d')!;
      ctx.drawImage(made, 0, 0);
      setLevels(histogram(ctx.getImageData(0, 0, c.width, c.height).data));
    });
  }, [img, settings, before]);

  const looks = useMemo(() => [...LOOKS, ...mine], [mine]);
  const slider = ([key, name, min, max, step]: [NumberKey, string, number, number, number]) => (
    <label className="slider" key={key}>
      <span>{name} {settings[key]}</span>
      <input type="range" aria-label={name} min={min} max={max} step={step} value={settings[key]} onChange={(e) => setSettings({ ...settings, [key]: Number(e.target.value), ...(key === 'mapAmount' && !settings.gradient ? { gradient: MAP } : {}) })} />
    </label>
  );
  const keep = () => {
    const next: [string, Partial<Develop>][] = [...mine, [`Mine ${mine.length + 1}`, cleanLook(settings)]];
    setMine(next);
    localStorage.setItem(SAVED, JSON.stringify(next.map(([name, s]) => ({ name, settings: s }))));
    toast('Saved with your filters.');
  };

  const apply = async () => {
    setBusy(true);
    try {
      const out = document.createElement('canvas');
      await paintAway(out, img!, 4096, settings);
      const blob = await new Promise<Blob>((res, rej) => out.toBlob((b) => (b ? res(b) : rej(new Error('The browser could not save the result.'))), 'image/png'));
      if (await replacePicture(id, blob)) {
        const made = useEditor.getState().page().objects[id].assetId;
        useEditor.getState().commit((p) => ({ ...p, objects: { ...p.objects, [id]: { ...p.objects[id], meta: { ...p.objects[id].meta, develop: { from: source.current, made, settings } } } } }));
        toast('Picture updated. Open this again to change the same settings.');
      }
      onClose();
    } catch (e) { fail(e); setBusy(false); }
  };

  const applyAll = async () => {
    setBusy(true);
    try {
      for (const other of others) {
        const picture = await load(useEditor.getState().page().objects[other].assetId!);
        const out = document.createElement('canvas');
        await paintAway(out, picture, 4096, settings);
        const blob = await new Promise<Blob>((res, rej) => out.toBlob((b) => (b ? res(b) : rej(new Error('The browser could not save the result.'))), 'image/png'));
        await replacePicture(other, blob);
      }
      await apply();
    } catch (e) { fail(e); setBusy(false); }
  };

  return (
    <Dialog title="Light, colour and detail" onClose={onClose} wide>
      <canvas ref={view} className="develop-view" role="img" aria-label="Preview" />
      <svg className="histogram" viewBox="0 0 256 40" preserveAspectRatio="none" role="img" aria-label="Histogram">
        <path d={`M0 40${levels.map((v, i) => `L${i} ${40 - Math.sqrt(v / (Math.max(...levels) || 1)) * 40}`).join('')}L255 40Z`} fill="currentColor" />
      </svg>
      <div className="btn-row" role="tablist" aria-label="Kind of change">
        {([['filters', 'Filters'], ['light', 'Light and detail'], ['curves', 'Curves'], ['colour', 'Colour']] as const).map(([k, n]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} className={`btn${tab === k ? ' on' : ''}`} onClick={() => setTab(k)}>{n}</button>
        ))}
        <span className="spacer" />
        <button type="button" className="btn" aria-pressed={before} onClick={() => setBefore(!before)}>{before ? 'Show changes' : 'Show original'}</button>
      </div>
      {tab === 'filters' && img && (
        <>
          <div className="looks">
            {looks.map(([name, look]) => <Thumb key={name} img={img} name={name} look={look} on={picked === name} pick={() => { setPicked(name); setSettings({ ...NEUTRAL, ...look }); }} />)}
          </div>
          {settings.effect && slider(['effectAmount', 'Strength', 0, 100, 1])}
          <button type="button" className="btn" onClick={keep}>Save as my filter</button>
        </>
      )}
      {tab === 'light' && <div className="develop-grid">{CONTROLS.map(slider)}</div>}
      {tab === 'curves' && <CurveEditor curves={settings.curves} onChange={(curves) => setSettings({ ...settings, curves })} />}
      {tab === 'colour' && (
        <>
          <div className="develop-grid">{BALANCE.map(slider)}</div>
          <div className="btn-row" role="group" aria-label="Gradient map">
            <span>Gradient map</span>
            {['Shadows', 'Middle tones', 'Highlights'].map((n, i) => (
              <input key={n} type="color" aria-label={`${n} colour`} value={(settings.gradient ?? MAP)[i]} onChange={(e) => setSettings({ ...settings, gradient: (settings.gradient ?? MAP).map((c, j) => (j === i ? e.target.value : c)), mapAmount: settings.mapAmount || 100 })} />
            ))}
          </div>
          {slider(['mapAmount', 'Gradient map strength', 0, 100, 1])}
          <div className="btn-row">
            <label className="btn">Load a .cube colour file
              <input type="file" hidden accept=".cube" aria-label="Load a .cube colour file" onChange={async (e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (!file) return;
                try {
                  if (file.size > 80e6) throw new Error('That colour file is too large.');
                  const lut = parseCube(await file.text(), file.name.replace(/\.cube$/i, ''));
                  setSettings((s) => ({ ...s, lut, lutAmount: 100 }));
                } catch (err) { fail(err); }
              }} />
            </label>
            {settings.lut && <button type="button" className="btn" onClick={() => setSettings({ ...settings, lut: undefined })}>Remove {settings.lut.name}</button>}
          </div>
          {settings.lut && slider(['lutAmount', 'Colour file strength', 0, 100, 1])}
        </>
      )}
      <div className="btn-row">
        <button type="button" className="btn" onClick={() => setSettings(NEUTRAL)}>Reset</button>
        <span className="spacer" />
        {others.length > 0 && <button type="button" className="btn" disabled={busy} onClick={() => void applyAll()}>Apply to all {others.length + 1} selected</button>}
        <button type="button" className="btn primary" disabled={!img || busy} onClick={() => void apply()}>{busy ? 'Saving…' : 'Apply to picture'}</button>
      </div>
    </Dialog>
  );
}
