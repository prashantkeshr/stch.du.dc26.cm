// Pen, tablet and finger settings, with a patch to try the pressure on.
import { useRef, useState } from 'react';
import { loadInput, pressureCurve, saveInput, type InputSettings } from '../model/input';
import { Dialog } from '../ui/controls';

export function PenDialog({ onClose }: { onClose: () => void }) {
  const [s, setS] = useState(loadInput);
  const [seen, setSeen] = useState('Draw in the box to test your pen.');
  const last = useRef<{ x: number; y: number } | null>(null);
  const change = (p: Partial<InputSettings>) => { const next = { ...s, ...p }; saveInput(next); setS(next); };
  const at = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * e.currentTarget.width, y: ((e.clientY - r.top) / r.height) * e.currentTarget.height };
  };
  return (
    <Dialog title="Pen and touch" onClose={onClose}>
      <label className="slider">
        <span>Pressure feel {s.softness > 0 ? `softer ${s.softness}` : s.softness < 0 ? `firmer ${-s.softness}` : 'as drawn'}</span>
        <input type="range" aria-label="Pressure feel" min={-100} max={100} step={5} value={s.softness} onChange={(e) => change({ softness: Number(e.target.value) })} />
      </label>
      <label className="check"><input type="checkbox" checked={s.penOnly} onChange={(e) => change({ penOnly: e.target.checked })} />Only the pen draws; fingers move the page</label>
      <label className="check"><input type="checkbox" checked={s.tilt} onChange={(e) => change({ tilt: e.target.checked })} />Tilting the pen widens the pencil</label>
      <label className="check"><input type="checkbox" checked={s.taps} onChange={(e) => change({ taps: e.target.checked })} />Tap with two fingers to undo, three to redo</label>
      <canvas className="pen-test" width={440} height={140} aria-label="Pen test patch"
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); last.current = at(e); }}
        onPointerUp={() => (last.current = null)}
        onPointerMove={(e) => {
          if (e.pointerType === 'pen') setSeen(`Pen found. Pressure ${Math.round(e.pressure * 100)}%, tilt ${Math.round(e.tiltX)}° by ${Math.round(e.tiltY)}°.`);
          if (!last.current) return;
          const p = at(e), ctx = e.currentTarget.getContext('2d')!;
          ctx.lineCap = 'round';
          ctx.strokeStyle = getComputedStyle(e.currentTarget).color;
          ctx.lineWidth = 1 + 14 * pressureCurve(e.pointerType === 'pen' ? e.pressure : 0.5, s.softness);
          ctx.beginPath(); ctx.moveTo(last.current.x, last.current.y); ctx.lineTo(p.x, p.y); ctx.stroke();
          last.current = p;
        }} />
      <p className="hint" role="status">{seen}</p>
      <p className="hint">A writing pad or graphics tablet works as a pen. Flip the pen to erase; hold its side button to move the page.</p>
    </Dialog>
  );
}
