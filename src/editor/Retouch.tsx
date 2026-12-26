// A small picture editor: paint, erase, clone, heal and selections. The original picture is kept for undo.
import { useEffect, useRef, useState } from 'react';
import { createObj } from '../model/factory';
import * as cmd from '../store/commands';
import { tune, type Touch, dab, maskCount, polygonMask, push, removeSelected, smudge, soften, wandMask, type Brush, type Mask, type Pixels } from '../model/retouch';

const isTouch = (t: string): t is Touch => ['dodge', 'burn', 'sponge', 'redeye'].includes(t);
import type { Point } from '../model/types';
import { useEditor } from '../store/editor';
import { storeImage } from '../storage/assets';
import { db } from '../storage/db';
import { Dialog, fail, toast } from '../ui/controls';
import { replacePicture } from './imageActions';

const TOOLS = [['paint', 'Paint'], ['erase', 'Erase'], ['clone', 'Clone'], ['heal', 'Heal'], ['push', 'Push (liquify)'], ['smudge', 'Smudge'], ['blur', 'Blur'], ['dodge', 'Dodge'], ['burn', 'Burn'], ['sponge', 'Sponge'], ['redeye', 'Red eye'], ['rect', 'Select box'], ['lasso', 'Select freely'], ['wand', 'Select colour']] as const;
type Tool = (typeof TOOLS)[number][0];
const MAX_UNDO = 10;

export function Retouch({ id, onClose }: { id: string; onClose: () => void }) {
  const view = useRef<HTMLCanvasElement>(null);
  const over = useRef<HTMLCanvasElement>(null);
  const img = useRef<ImageData | null>(null);
  const undo = useRef<Uint8ClampedArray<ArrayBuffer>[]>([]);
  const mask = useRef<Mask>(null);
  const source = useRef<Point | null>(null);
  const stroke = useRef<{ brush?: Brush; last: Point; start: Point; path: Point[] } | null>(null);
  const [tool, setTool] = useState<Tool>('paint');
  const [color, setColor] = useState('#d9372b');
  const [size, setSize] = useState(24);
  const [ready, setReady] = useState(false);
  const [changed, setChanged] = useState(false);
  const [picking, setPicking] = useState(false);
  const [selected, setSelected] = useState(false);

  useEffect(() => {
    let live = true;
    (async () => {
      const o = useEditor.getState().page().objects[id];
      const row = o?.assetId ? await db.assets.get(o.assetId) : undefined;
      if (!row) throw new Error('The picture file is missing.');
      const url = URL.createObjectURL(row.blob);
      const picture = new Image();
      picture.src = url;
      await picture.decode().finally(() => URL.revokeObjectURL(url));
      if (!live) return;
      for (const c of [view.current!, over.current!]) {
        c.width = picture.naturalWidth || 1024;
        c.height = picture.naturalHeight || 1024;
      }
      const ctx = view.current!.getContext('2d', { willReadFrequently: true })!;
      ctx.drawImage(picture, 0, 0, view.current!.width, view.current!.height);
      img.current = ctx.getImageData(0, 0, view.current!.width, view.current!.height);
      setReady(true);
    })().catch(fail);
    return () => { live = false; };
  }, [id]);

  const show = (r?: { x: number; y: number; width: number; height: number }) => {
    const ctx = view.current!.getContext('2d')!;
    if (r) ctx.putImageData(img.current!, 0, 0, r.x, r.y, r.width, r.height);
    else ctx.putImageData(img.current!, 0, 0);
  };
  const select = (next: Mask) => {
    mask.current = next && maskCount(next) ? next : null;
    setSelected(!!mask.current);
    const c = over.current!, ctx = c.getContext('2d')!;
    ctx.clearRect(0, 0, c.width, c.height);
    if (!mask.current) return;
    const tint = ctx.createImageData(c.width, c.height);
    mask.current.forEach((v, i) => { if (v) tint.data.set([192, 22, 74, 90], i * 4); });
    ctx.putImageData(tint, 0, 0);
  };
  const remember = () => {
    undo.current.push(img.current!.data.slice());
    if (undo.current.length > MAX_UNDO) undo.current.shift();
    setChanged(true);
  };

  const at = (e: React.PointerEvent): Point => {
    const c = view.current!, r = c.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * c.width, y: ((e.clientY - r.top) / r.height) * c.height };
  };
  /** Brush size is in screen pixels, so it looks the same on any picture. */
  const radius = () => (size / 2) * (view.current!.width / view.current!.getBoundingClientRect().width);
  const touch = (p: Point) => show(dab(img.current!, p.x, p.y, radius(), stroke.current!.brush!, mask.current));

  const down = (e: React.PointerEvent) => {
    if (!ready) return;
    const p = at(e), copying = tool === 'clone' || tool === 'heal';
    if (copying && (e.altKey || picking || !source.current)) {
      source.current = p;
      setPicking(false);
      return toast('Source set. Now drag where it should go.');
    }
    if (tool === 'wand') return select(wandMask(img.current!, p.x, p.y, 12));
    e.currentTarget.setPointerCapture(e.pointerId);
    stroke.current = { last: p, start: p, path: [p] };
    if (tool === 'rect' || tool === 'lasso') return;
    remember();
    if (tool === 'push' || tool === 'smudge') return;
    if (tool === 'blur') return show(soften(img.current!, p.x, p.y, radius()));
    if (isTouch(tool)) return show(tune(img.current!, p.x, p.y, radius(), tool, mask.current));
    const hex = (i: number) => parseInt(color.slice(i, i + 2), 16);
    stroke.current.brush = tool === 'paint' ? { mode: 'paint', color: [hex(1), hex(3), hex(5)] } : tool === 'erase' ? { mode: 'erase' }
      : { mode: tool, from: { data: img.current!.data.slice(), width: img.current!.width, height: img.current!.height } as Pixels, dx: source.current!.x - p.x, dy: source.current!.y - p.y };
    touch(p);
  };

  const move = (e: React.PointerEvent) => {
    const s = stroke.current;
    if (!s) return;
    const p = at(e);
    if (tool === 'rect' || tool === 'lasso') {
      s.path.push(p);
      const ctx = over.current!.getContext('2d')!;
      ctx.clearRect(0, 0, over.current!.width, over.current!.height);
      ctx.strokeStyle = '#c0164a';
      ctx.lineWidth = over.current!.width / over.current!.getBoundingClientRect().width;
      if (tool === 'rect') ctx.strokeRect(s.start.x, s.start.y, p.x - s.start.x, p.y - s.start.y);
      else { ctx.beginPath(); s.path.forEach((q, i) => (i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y))); ctx.stroke(); }
      return;
    }
    if (tool === 'blur') return show(soften(img.current!, p.x, p.y, radius()));
    if (isTouch(tool)) {
      // Spaced out, so holding still does not burn a hole.
      if (Math.hypot(p.x - s.last.x, p.y - s.last.y) >= radius() / 3) { show(tune(img.current!, p.x, p.y, radius(), tool, mask.current)); s.last = p; }
      return;
    }
    if (tool === 'push' || tool === 'smudge') {
      if (Math.hypot(p.x - s.last.x, p.y - s.last.y) < 1) return;
      show((tool === 'push' ? push : smudge)(img.current!, p.x, p.y, radius(), p.x - s.last.x, p.y - s.last.y));
      s.last = p;
      return;
    }
    // Fill the gap since the last event so fast strokes stay continuous.
    const gap = Math.max(1, radius() / 4), length = Math.hypot(p.x - s.last.x, p.y - s.last.y);
    for (let d = gap; d <= length; d += gap) touch({ x: s.last.x + ((p.x - s.last.x) * d) / length, y: s.last.y + ((p.y - s.last.y) * d) / length });
    if (length >= gap) s.last = p;
  };

  const up = (e: React.PointerEvent) => {
    const s = stroke.current;
    stroke.current = null;
    if (!s || (tool !== 'rect' && tool !== 'lasso')) return;
    const p = at(e), { width, height } = view.current!;
    const shape = tool === 'rect' ? [s.start, { x: p.x, y: s.start.y }, p, { x: s.start.x, y: p.y }] : s.path;
    select(polygonMask(shape, width, height));
  };

  /** The selected pixels as a picture of their own, placed beside the original. */
  const lift = async () => {
    const { width } = view.current!;
    let x0 = width, y0 = Infinity, x1 = 0, y1 = 0;
    mask.current!.forEach((v, i) => {
      if (!v) return;
      const x = i % width, y = (i / width) | 0;
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    });
    const cut = new ImageData(img.current!.data.slice(), width);
    mask.current!.forEach((v, i) => { if (!v) cut.data[i * 4 + 3] = 0; });
    const c = document.createElement('canvas');
    c.width = x1 - x0 + 1;
    c.height = y1 - y0 + 1;
    c.getContext('2d')!.putImageData(cut, -x0, -y0);
    const blob = await new Promise<Blob | null>((done) => c.toBlob(done, 'image/png'));
    const meta = await storeImage(blob!, 'Selection');
    const o = useEditor.getState().page().objects[id];
    const k = o.width / width;
    const store = useEditor.getState();
    store.commitDoc((d) => ({ ...d, assets: { ...d.assets, [meta.id]: meta } }));
    store.commit((page) => cmd.addObj(page, createObj('image', { x: o.x + o.width + 20, y: o.y, width: Math.round(c.width * k), height: Math.round(c.height * k), assetId: meta.id })));
    toast('Copied the selection to a new picture.');
  };

  const apply = async () => {
    const blob = await new Promise<Blob | null>((done) => view.current!.toBlob(done, 'image/png'));
    if (blob) await replacePicture(id, blob);
    onClose();
  };

  return (
    <Dialog title="Retouch picture" onClose={onClose}>
      <div className="retouch">
        <div className="retouch-tools" role="toolbar" aria-label="Retouch tools">
          {TOOLS.map(([key, name]) => (
            <button key={key} type="button" className={`btn${tool === key ? ' on' : ''}`} aria-pressed={tool === key} onClick={() => setTool(key)}>{name}</button>
          ))}
          {tool === 'paint' && <input type="color" aria-label="Paint colour" value={color} onChange={(e) => setColor(e.target.value)} />}
          {['paint', 'erase', 'clone', 'heal', 'push', 'smudge', 'blur', 'dodge', 'burn', 'sponge', 'redeye'].includes(tool) && (
            <label>Size <input type="range" aria-label="Brush size" min={4} max={120} value={size} onChange={(e) => setSize(Number(e.target.value))} /></label>
          )}
          {(tool === 'clone' || tool === 'heal') && <button type="button" className={`btn${picking ? ' on' : ''}`} onClick={() => setPicking(!picking)}>Pick source</button>}
        </div>
        <div className="retouch-stage">
          <div className="wrap">
            <canvas ref={view} aria-label="Picture" onPointerDown={down} onPointerMove={move} onPointerUp={up} />
            <canvas ref={over} aria-hidden />
          </div>
        </div>
        <p className="hint">{tool === 'clone' || tool === 'heal' ? 'Click the spot to copy from (or Alt-click any time), then paint over the flaw.' : 'A selection limits where paint and erase work.'}</p>
        <div className="retouch-tools">
          <button type="button" className="btn" disabled={!undo.current.length} onClick={() => {
            img.current!.data.set(undo.current.pop()!);
            show();
            setChanged(undo.current.length > 0);
          }}>Undo</button>
          {selected && (
            <>
              <button type="button" className="btn" onClick={() => { remember(); mask.current!.forEach((v, i) => { if (v) img.current!.data[i * 4 + 3] = 0; }); show(); }}>Delete selected</button>
              <button type="button" className="btn" onClick={() => { remember(); removeSelected(img.current!, mask.current!); show(); select(null); }}>Remove and fill in</button>
              <button type="button" className="btn" onClick={() => void lift().catch(fail)}>Copy as new picture</button>
              <button type="button" className="btn" onClick={() => select(null)}>Deselect</button>
            </>
          )}
          <span className="spacer" />
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button type="button" className="btn on" disabled={!changed} onClick={() => void apply().catch(fail)}>Apply</button>
        </div>
      </div>
    </Dialog>
  );
}
