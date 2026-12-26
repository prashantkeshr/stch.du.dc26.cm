// Photograph a page or board, drag the four corners, and it arrives flat.
import { useEffect, useRef, useState } from 'react';
import { warp, type Quad } from '../model/warp';
import { Dialog, fail } from '../ui/controls';

const LIMIT = 1800;
const INSET: Quad = [[0.06, 0.06], [0.94, 0.06], [0.94, 0.94], [0.06, 0.94]];

export function ScanDialog({ onClose, onDone, source }: { onClose: () => void; onDone: (picture: Blob) => Promise<unknown>; /** straighten a picture already on the page */ source?: Blob }) {
  const [url, setUrl] = useState('');
  const [quad, setQuad] = useState<Quad>(INSET);
  const [busy, setBusy] = useState(false);
  const img = useRef<HTMLImageElement>(null);
  const held = useRef(-1);

  const load = (file?: Blob) => { if (file) { setUrl(URL.createObjectURL(file)); setQuad(INSET); } };
  useEffect(() => load(source), [source]);
  useEffect(() => () => URL.revokeObjectURL(url), [url]);

  const move = (i: number, x: number, y: number) => setQuad((q) => q.map((c, k) => (k === i ? [Math.min(1, Math.max(0, x)), Math.min(1, Math.max(0, y))] : c)) as Quad);

  const apply = async () => {
    setBusy(true);
    try {
      const el = img.current!;
      const k = Math.min(1, LIMIT / Math.max(el.naturalWidth, el.naturalHeight));
      const sw = Math.round(el.naturalWidth * k), sh = Math.round(el.naturalHeight * k);
      const canvas = document.createElement('canvas');
      canvas.width = sw;
      canvas.height = sh;
      const ctx = canvas.getContext('2d')!;
      ctx.drawImage(el, 0, 0, sw, sh);
      const px = quad.map(([x, y]) => [x * (sw - 1), y * (sh - 1)]) as Quad;
      const side = (a: number, b: number) => Math.hypot(px[a][0] - px[b][0], px[a][1] - px[b][1]);
      const w = Math.max(2, Math.round((side(0, 1) + side(3, 2)) / 2)), h = Math.max(2, Math.round((side(0, 3) + side(1, 2)) / 2));
      const flat = warp(ctx.getImageData(0, 0, sw, sh).data, sw, sh, px, w, h);
      canvas.width = w;
      canvas.height = h;
      canvas.getContext('2d')!.putImageData(new ImageData(flat as Uint8ClampedArray<ArrayBuffer>, w, h), 0, 0);
      const blob = await new Promise<Blob>((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error('The browser could not save the result.'))), 'image/jpeg', 0.92));
      await onDone(blob);
      onClose();
    } catch (e) { fail(e); setBusy(false); }
  };

  return (
    <Dialog title={source ? 'Straighten perspective' : 'Scan a page'} onClose={onClose} wide>
      {!source && <label className="btn file-btn">Take or choose a photo<input type="file" accept="image/*" capture="environment" aria-label="Photo to scan" onChange={(e) => load(e.target.files?.[0])} /></label>}
      {url && (
        <>
          <div className="scan-frame"
            onPointerMove={(e) => { if (held.current < 0) return; const r = img.current!.getBoundingClientRect(); move(held.current, (e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height); }}
            onPointerUp={() => (held.current = -1)}>
            <img ref={img} src={url} alt="Photo to straighten" draggable={false} />
            <svg viewBox="0 0 1 1" preserveAspectRatio="none" aria-hidden><polygon points={quad.map((p) => p.join(',')).join(' ')} /></svg>
            {quad.map(([x, y], i) => (
              <button key={i} type="button" className="scan-corner" style={{ left: `${x * 100}%`, top: `${y * 100}%` }} aria-label={`Corner ${i + 1}`}
                onPointerDown={(e) => { held.current = i; e.currentTarget.parentElement!.setPointerCapture(e.pointerId); }}
                onKeyDown={(e) => {
                  const by = { ArrowLeft: [-0.01, 0], ArrowRight: [0.01, 0], ArrowUp: [0, -0.01], ArrowDown: [0, 0.01] }[e.key];
                  if (by) { e.preventDefault(); move(i, x + by[0], y + by[1]); }
                }} />
            ))}
          </div>
          <button type="button" className="btn primary block" disabled={busy} onClick={() => void apply()}>{busy ? 'Working…' : 'Straighten and add'}</button>
        </>
      )}
    </Dialog>
  );
}
