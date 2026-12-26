// Turn, straighten and resize the pixels of a picture. The original stays in undo.
import { useEffect, useRef, useState } from 'react';
import { innerCrop } from '../model/collage';
import * as cmd from '../store/commands';
import { useEditor } from '../store/editor';
import { db } from '../storage/db';
import { storeImage } from '../storage/assets';
import { Dialog, NumberField, fail, toast } from '../ui/controls';

export function SizeDialog({ id, onClose }: { id: string; onClose: () => void }) {
  const source = useRef<HTMLImageElement | null>(null);
  const view = useRef<HTMLCanvasElement>(null);
  const [turns, setTurns] = useState(0);
  const [tilt, setTilt] = useState(0);
  const [width, setWidth] = useState(0);
  const [ready, setReady] = useState(false);

  /** The visible part of the original, in its own pixels. */
  const part = () => {
    const o = useEditor.getState().page().objects[id], img = source.current!;
    const c = o.crop ?? { x: 0, y: 0, w: 1, h: 1 };
    return { x: c.x * img.naturalWidth, y: c.y * img.naturalHeight, w: c.w * img.naturalWidth, h: c.h * img.naturalHeight };
  };
  const natural = () => {
    const p = part(), [w, h] = turns % 2 ? [p.h, p.w] : [p.w, p.h];
    return innerCrop(w, h, tilt);
  };
  const render = (into: HTMLCanvasElement, outWidth: number) => {
    const p = part(), size = natural(), k = outWidth / size.width;
    into.width = Math.max(1, Math.round(outWidth));
    into.height = Math.max(1, Math.round(size.height * k));
    const ctx = into.getContext('2d')!;
    ctx.imageSmoothingQuality = 'high';
    ctx.translate(into.width / 2, into.height / 2);
    ctx.scale(k, k);
    ctx.rotate((tilt * Math.PI) / 180);
    ctx.rotate((turns * Math.PI) / 2);
    ctx.drawImage(source.current!, p.x, p.y, p.w, p.h, -p.w / 2, -p.h / 2, p.w, p.h);
  };

  useEffect(() => {
    let live = true;
    (async () => {
      const o = useEditor.getState().page().objects[id];
      const row = o?.assetId ? await db.assets.get(o.assetId) : undefined;
      if (!row) throw new Error('The picture file is missing.');
      const url = URL.createObjectURL(row.blob);
      const img = new Image();
      img.src = url;
      await img.decode().finally(() => URL.revokeObjectURL(url));
      if (!live) return;
      source.current = img;
      setWidth(Math.round(part().w));
      setReady(true);
    })().catch(fail);
    return () => { live = false; };
  }, [id]);
  useEffect(() => {
    if (!ready) return;
    // Start from the real pixels of the new shape, so nothing is stretched unless asked.
    setWidth(natural().width);
    render(view.current!, Math.min(480, natural().width));
  }, [ready, turns, tilt]);

  const apply = async () => {
    const doc = useEditor.getState().doc, o = useEditor.getState().page().objects[id];
    const out = document.createElement('canvas');
    const asked = Math.min(8000, width);
    render(out, asked);
    const blob = await new Promise<Blob | null>((done) => out.toBlob(done, 'image/png'));
    const old = doc.assets[o.assetId!];
    const meta = await storeImage(blob!, old.name, { credit: old.credit, source: old.source });
    if (useEditor.getState().doc !== doc) return toast('The drawing changed, so the picture was left as it was.');
    // Keeps the same size on the page per source pixel, about the same middle.
    const per = o.width / part().w, shape = natural();
    const w = shape.width * per, h = shape.height * per;
    useEditor.getState().commitDoc((d) => ({
      ...d, assets: { ...d.assets, [meta.id]: meta },
      pages: d.pages.map((p) => (p.id === d.activePageId ? cmd.patch(p, [id], () => ({ assetId: meta.id, crop: undefined, x: o.x + (o.width - w) / 2, y: o.y + (o.height - h) / 2, width: w, height: h })) : p)),
    }));
    onClose();
  };

  const full = ready ? natural() : { width: 1, height: 1 };
  return (
    <Dialog title="Turn, straighten and resize" onClose={onClose}>
      <canvas ref={view} className="size-preview" aria-label="Preview" />
      <div className="btn-row">
        <button type="button" className="btn" onClick={() => setTurns((turns + 3) % 4)}>Turn left</button>
        <button type="button" className="btn" onClick={() => setTurns((turns + 1) % 4)}>Turn right</button>
      </div>
      <label className="slider">
        <span>Straighten {tilt}°</span>
        <input type="range" aria-label="Straighten" min={-45} max={45} step={0.5} value={tilt} onChange={(e) => setTilt(Number(e.target.value))} />
      </label>
      <NumberField label="Width in pixels" min={1} max={8000} value={width} onChange={(v) => setWidth(Math.round(v))} />
      <p className="hint">{ready ? `Result: ${width} × ${Math.round((width * full.height) / full.width)} pixels` : 'Loading the picture…'}</p>
      <button type="button" className="btn on" disabled={!ready} onClick={() => void apply().catch(fail)}>Apply</button>
    </Dialog>
  );
}
