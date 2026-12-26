import { useEffect, useRef, useState } from 'react';
import { CONTROLS, develop, histogram, NEUTRAL, type Develop } from '../model/develop';
import { useEditor } from '../store/editor';
import { db } from '../storage/db';
import { Dialog, fail, toast } from '../ui/controls';
import { replacePicture } from './imageActions';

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

/** Draws the picture no larger than `limit` on its long side, developed. */
function paint(canvas: HTMLCanvasElement, img: HTMLImageElement, limit: number, settings: Develop) {
  const w = img.naturalWidth || 1024, h = img.naturalHeight || 1024;
  const k = Math.min(1, limit / Math.max(w, h));
  canvas.width = Math.max(1, Math.round(w * k));
  canvas.height = Math.max(1, Math.round(h * k));
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
  develop(data.data, canvas.width, canvas.height, settings);
  ctx.putImageData(data, 0, 0);
}

export function DevelopDialog({ id, onClose }: { id: string; onClose: () => void }) {
  const [settings, setSettings] = useState<Develop>(NEUTRAL);
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [busy, setBusy] = useState(false);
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
  useEffect(() => {
    if (!img) return;
    const frame = requestAnimationFrame(() => {
      const c = view.current;
      if (!c) return;
      paint(c, img, 640, settings);
      setLevels(histogram(c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data));
    });
    return () => cancelAnimationFrame(frame);
  }, [img, settings]);

  const apply = async () => {
    setBusy(true);
    try {
      const out = document.createElement('canvas');
      paint(out, img!, 4096, settings);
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
        paint(out, picture, 4096, settings);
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
      <div className="develop-grid">
        {CONTROLS.map(([key, name, min, max, step]) => (
          <label className="slider" key={key}>
            <span>{name} {settings[key]}</span>
            <input type="range" aria-label={name} min={min} max={max} step={step} value={settings[key]} onChange={(e) => setSettings({ ...settings, [key]: Number(e.target.value) })} />
          </label>
        ))}
      </div>
      <div className="btn-row">
        <button type="button" className="btn" onClick={() => setSettings(NEUTRAL)}>Reset</button>
        <span className="spacer" />
        {others.length > 0 && <button type="button" className="btn" disabled={busy} onClick={() => void applyAll()}>Apply to all {others.length + 1} selected</button>}
        <button type="button" className="btn primary" disabled={!img || busy} onClick={() => void apply()}>{busy ? 'Saving…' : 'Apply to picture'}</button>
      </div>
    </Dialog>
  );
}
