// Pull points of a grid to bend a picture. Two by two moves the corners, for perspective.
import { useEffect, useRef, useState } from 'react';
import { affine, grid } from '../model/mesh';
import type { Point } from '../model/types';
import * as cmd from '../store/commands';
import { useEditor } from '../store/editor';
import { storeImage } from '../storage/assets';
import { Dialog, fail, toast } from '../ui/controls';
import { readPixels, toCanvas } from './retouchLayers';

export function WarpDialog({ id, onClose }: { id: string; onClose: () => void }) {
  const source = useRef<HTMLCanvasElement | null>(null);
  const view = useRef<HTMLCanvasElement>(null);
  const [n, setN] = useState(3);
  const [points, setPoints] = useState<Point[]>([]);
  const [moved, setMoved] = useState(false);
  const held = useRef<number | null>(null);

  useEffect(() => {
    let live = true;
    (async () => {
      const o = useEditor.getState().page().objects[id];
      const pixels = await readPixels(o.assetId!);
      if (!live) return;
      source.current = toCanvas(pixels);
      setPoints(grid(pixels.width, pixels.height, 3));
    })().catch(fail);
    return () => { live = false; };
  }, [id]);

  /** Draws the bent picture; each cell is two triangles. */
  const render = (into: HTMLCanvasElement, box: { x: number; y: number; width: number; height: number }) => {
    const img = source.current!, from = grid(img.width, img.height, n);
    into.width = Math.ceil(box.width);
    into.height = Math.ceil(box.height);
    const ctx = into.getContext('2d')!;
    for (let row = 0; row < n - 1; row++)
      for (let col = 0; col < n - 1; col++) {
        const a = row * n + col;
        for (const tri of [[a, a + 1, a + n], [a + 1, a + n + 1, a + n]]) {
          const to = tri.map((i) => ({ x: points[i].x - box.x, y: points[i].y - box.y }));
          const mid = { x: (to[0].x + to[1].x + to[2].x) / 3, y: (to[0].y + to[1].y + to[2].y) / 3 };
          ctx.save();
          ctx.beginPath();
          // Slightly larger than the triangle, so no seams show between neighbours.
          to.forEach((p, i) => { const far = Math.hypot(p.x - mid.x, p.y - mid.y) || 1, q = { x: p.x + ((p.x - mid.x) / far) * 0.8, y: p.y + ((p.y - mid.y) / far) * 0.8 }; if (i) ctx.lineTo(q.x, q.y); else ctx.moveTo(q.x, q.y); });
          ctx.clip();
          ctx.transform(...affine(tri.map((i) => from[i]), to));
          ctx.drawImage(img, 0, 0);
          ctx.restore();
        }
      }
  };

  const img = source.current;
  // Room around the picture so points can be pulled outwards.
  const pad = img ? Math.max(img.width, img.height) * 0.2 : 0;
  const stage = img ? { x: -pad, y: -pad, width: img.width + pad * 2, height: img.height + pad * 2 } : { x: 0, y: 0, width: 1, height: 1 };
  useEffect(() => { if (source.current && points.length === n * n) render(view.current!, stage); }, [points]);

  const change = (size: number) => { setN(size); setMoved(false); setPoints(grid(img!.width, img!.height, size)); };
  const drag = (e: React.PointerEvent<SVGSVGElement>) => {
    if (held.current === null) return;
    const r = e.currentTarget.getBoundingClientRect();
    const p = { x: stage.x + ((e.clientX - r.left) / r.width) * stage.width, y: stage.y + ((e.clientY - r.top) / r.height) * stage.height };
    setMoved(true);
    setPoints((all) => all.map((q, i) => (i === held.current ? p : q)));
  };
  const apply = async () => {
    const xs = points.map((p) => p.x), ys = points.map((p) => p.y);
    const box = { x: Math.min(...xs), y: Math.min(...ys), width: Math.max(...xs) - Math.min(...xs), height: Math.max(...ys) - Math.min(...ys) };
    if (box.width < 1 || box.height < 1 || box.width * box.height > 40e6) return toast('That shape cannot be made into a picture.');
    const doc = useEditor.getState().doc, o = useEditor.getState().page().objects[id];
    const out = document.createElement('canvas');
    render(out, box);
    const blob = await new Promise<Blob | null>((done) => out.toBlob(done, 'image/png'));
    const meta = await storeImage(blob!, doc.assets[o.assetId!].name);
    if (useEditor.getState().doc !== doc) return;
    const kx = o.width / img!.width, ky = o.height / img!.height;
    useEditor.getState().commitDoc((d) => ({
      ...d, assets: { ...d.assets, [meta.id]: meta },
      pages: d.pages.map((p) => (p.id === d.activePageId ? cmd.patch(p, [id], () => ({ assetId: meta.id, crop: undefined, layers: undefined, x: o.x + box.x * kx, y: o.y + box.y * ky, width: box.width * kx, height: box.height * ky })) : p)),
    }));
    onClose();
  };

  return (
    <Dialog title="Warp picture" onClose={onClose}>
      <label className="field"><span>Grid</span>
        <select aria-label="Grid" value={n} disabled={!img} onChange={(e) => change(Number(e.target.value))}>
          <option value={2}>Corners only (perspective)</option><option value={3}>3 by 3</option><option value={4}>4 by 4</option><option value={5}>5 by 5</option>
        </select>
      </label>
      <div className="warp-stage">
        <canvas ref={view} aria-label="Warped picture" />
        {img && (
          <svg viewBox={`${stage.x} ${stage.y} ${stage.width} ${stage.height}`} onPointerMove={drag} onPointerUp={() => (held.current = null)}>
            {points.map((p, i) => (
              <circle key={i} cx={p.x} cy={p.y} r={stage.width / 70} role="button" aria-label={`Point ${i + 1}`} tabIndex={0}
                onPointerDown={(e) => { held.current = i; e.currentTarget.ownerSVGElement!.setPointerCapture(e.pointerId); }}
                onKeyDown={(e) => {
                  const step = stage.width / 100, d = ({ ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] } as Record<string, number[]>)[e.key];
                  if (!d) return;
                  e.preventDefault();
                  setMoved(true);
                  setPoints((all) => all.map((q, j) => (j === i ? { x: q.x + d[0], y: q.y + d[1] } : q)));
                }} />
            ))}
          </svg>
        )}
      </div>
      <div className="btn-row">
        <button type="button" className="btn" disabled={!moved} onClick={() => change(n)}>Reset</button>
        <button type="button" className="btn on" disabled={!moved} onClick={() => void apply().catch(fail)}>Apply</button>
      </div>
    </Dialog>
  );
}
