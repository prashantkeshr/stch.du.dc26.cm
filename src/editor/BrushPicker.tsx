// A brush list that shows what each brush draws.
import { Check, ChevronDown } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { BRUSHES, strokeLayers, strokeOutline, type Brush } from '../model/stroke';

const SAMPLE = Array.from({ length: 29 }, (_, i) => ({ x: 6 + i * 3, y: 12 - Math.sin((i / 28) * Math.PI * 2) * 6, p: 0.2 + 0.6 * Math.sin((i / 28) * Math.PI) }));
const LINE = `M${SAMPLE.map((q) => `${q.x} ${q.y.toFixed(1)}`).join('L')}`;

export function BrushSample({ brush }: { brush: Brush }) {
  const width = brush === 'marker' ? 8 : 3.5;
  const layers = strokeLayers(brush, width);
  const outline = strokeOutline(SAMPLE, width, brush);
  return (
    <svg width="96" height="24" viewBox="0 0 96 24" aria-hidden fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
      {outline ? <polygon points={outline.map((q) => `${q.x.toFixed(1)},${q.y.toFixed(1)}`).join(' ')} fill="currentColor" stroke="none" />
        : layers ? layers.map((l, i) => <path key={i} d={LINE} stroke={l.color ?? 'currentColor'} strokeWidth={l.width} strokeOpacity={l.alpha} strokeDasharray={l.dash?.join(' ')} transform={`translate(${l.dx} ${l.dy})`} />)
          : <path d={LINE} strokeWidth={width} strokeOpacity={brush === 'marker' ? 0.75 : 1} />}
    </svg>
  );
}

export function BrushPicker({ value, onChange }: { value: Brush; onChange: (b: Brush) => void }) {
  const [open, setOpen] = useState(false);
  const host = useRef<HTMLDivElement>(null);
  const name = BRUSHES.find(([v]) => v === value)?.[1] ?? 'Pen';
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => !host.current?.contains(e.target as Node) && setOpen(false);
    addEventListener('pointerdown', away, true);
    host.current?.querySelector<HTMLElement>('[aria-selected="true"]')?.focus();
    return () => removeEventListener('pointerdown', away, true);
  }, [open]);

  const keys = (e: React.KeyboardEvent) => {
    e.stopPropagation();
    if (e.key === 'Escape') return setOpen(false);
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    const items = [...host.current!.querySelectorAll<HTMLElement>('[role="option"]')];
    const at = items.indexOf(document.activeElement as HTMLElement);
    items[(at + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]?.focus();
  };

  return (
    <div className="brush-picker" ref={host} onKeyDown={keys}>
      <button type="button" className="btn" aria-haspopup="listbox" aria-expanded={open} aria-label={`Nib: ${name}`} onClick={() => setOpen(!open)}>
        <BrushSample brush={value} /><span>{name}</span><ChevronDown size={14} aria-hidden />
      </button>
      {open && (
        <ul role="listbox" aria-label="Nibs">
          {BRUSHES.map(([v, label]) => (
            <li key={v}>
              <button type="button" role="option" aria-selected={v === value} onClick={() => { onChange(v); setOpen(false); }}>
                <span>{label}</span><BrushSample brush={v} />{v === value ? <Check size={14} aria-hidden /> : <i />}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
