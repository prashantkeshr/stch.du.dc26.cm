// A tone curve with points to drag: click to add one, double-click or Delete to remove it.
import { useRef, useState } from 'react';
import type { Channel } from '../model/develop';
import { curveTable, type CurvePoint } from '../model/effects';

const INK: Record<Channel, string> = { rgb: 'currentColor', r: '#e5484d', g: '#2fa56a', b: '#3b6cf0' };
const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));

export function CurveEditor({ curves, onChange, single }: { /** one curve only, without the colour channels */ single?: boolean; curves: Partial<Record<Channel, CurvePoint[]>>; onChange: (next: Partial<Record<Channel, CurvePoint[]>>) => void }) {
  const [channel, setChannel] = useState<Channel>('rgb');
  const svg = useRef<SVGSVGElement>(null);
  const held = useRef<number | null>(null);
  const points = curves[channel] ?? [];
  const set = (next: CurvePoint[]) => onChange({ ...curves, [channel]: next });
  const at = (e: React.PointerEvent): CurvePoint => {
    const r = svg.current!.getBoundingClientRect();
    return { x: Math.max(1, Math.min(254, clamp(((e.clientX - r.left) / r.width) * 255))), y: clamp(255 - ((e.clientY - r.top) / r.height) * 255) };
  };
  const table = curveTable(points);
  return (
    <div className="curves">
      <div className="btn-row">
        {!single && (['rgb', 'r', 'g', 'b'] as const).map((c) => (
          <button key={c} type="button" className={`btn${channel === c ? ' on' : ''}`} aria-pressed={channel === c} onClick={() => setChannel(c)}>{c === 'rgb' ? 'All' : c === 'r' ? 'Red' : c === 'g' ? 'Green' : 'Blue'}</button>
        ))}
        <button type="button" className="btn" disabled={!points.length} onClick={() => set([])}>Straighten</button>
      </div>
      <svg ref={svg} viewBox="0 0 255 255" role="group" aria-label="Tone curve"
        onPointerDown={(e) => {
          const p = at(e);
          let i = points.findIndex((q) => Math.hypot(q.x - p.x, q.y - p.y) < 14);
          if (i < 0) { i = points.length; set([...points, p]); }
          held.current = i;
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => { if (held.current !== null) set(points.map((q, i) => (i === held.current ? at(e) : q))); }}
        onPointerUp={() => (held.current = null)}>
        <path d="M63.75 0V255M127.5 0V255M191.25 0V255M0 63.75H255M0 127.5H255M0 191.25H255" className="grid" />
        <polyline points={[...table].map((y, x) => `${x},${255 - y}`).join(' ')} fill="none" stroke={INK[channel]} strokeWidth="2" />
        {points.map((p, i) => (
          <circle key={i} cx={p.x} cy={255 - p.y} r="7" tabIndex={0} role="button" aria-label={`Point ${i + 1}: ${p.x} in, ${p.y} out`} fill={INK[channel]}
            onDoubleClick={() => set(points.filter((_, j) => j !== i))}
            onKeyDown={(e) => {
              const step = e.shiftKey ? 10 : 2;
              const move = ({ ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] } as Record<string, number[]>)[e.key];
              if (move) { e.preventDefault(); set(points.map((q, j) => (j === i ? { x: Math.max(1, Math.min(254, q.x + move[0])), y: clamp(q.y + move[1]) } : q))); }
              if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); set(points.filter((_, j) => j !== i)); }
            }} />
        ))}
      </svg>
      <button type="button" className="btn" onClick={() => set([...points, { x: 128, y: table[128] }])}>Add a point</button>
    </div>
  );
}
