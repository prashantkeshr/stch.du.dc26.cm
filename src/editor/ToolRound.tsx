import type { LucideIcon } from 'lucide-react';
import { useRef, useState, type PointerEvent as Press } from 'react';

const KEY = 'dsketch:round';
/** Where it rests: a side of the board, and how far down it, from 0 to 1. */
type Place = { side: 'left' | 'right'; at: number };

const saved = (): Place => {
  try {
    const p = JSON.parse(localStorage.getItem(KEY) ?? '') as Place;
    if ((p.side === 'left' || p.side === 'right') && Number.isFinite(p.at)) return { side: p.side, at: Math.min(1, Math.max(0, p.at)) };
  } catch { /* nothing kept yet */ }
  return { side: 'left', at: 0.38 };
};

const within = (v: number, max: number) => Math.min(max, Math.max(0, v));

/** The folded tool panel: a round button that can be dragged, and settles against the nearer side. */
export function ToolRound({ label, Icon, ink, onOpen }: { label: string; Icon: LucideIcon; ink?: string; onOpen(): void }) {
  const [place, setPlace] = useState(saved);
  const [held, setHeld] = useState<{ x: number; y: number } | null>(null);
  const grip = useRef<{ dx: number; dy: number; x: number; y: number; moved: boolean } | null>(null);
  const dragged = useRef(false);

  /** Where the button would be, measured from the corner of the board it floats over. */
  const spot = (e: Press<HTMLButtonElement>) => {
    const b = e.currentTarget, area = (b.offsetParent as HTMLElement).getBoundingClientRect(), g = grip.current!;
    const maxX = area.width - b.offsetWidth, maxY = area.height - b.offsetHeight;
    return { x: within(e.clientX - area.left - g.dx, maxX), y: within(e.clientY - area.top - g.dy, maxY), maxX, maxY };
  };
  const down = (e: Press<HTMLButtonElement>) => {
    e.stopPropagation();
    const r = e.currentTarget.getBoundingClientRect();
    grip.current = { dx: e.clientX - r.left, dy: e.clientY - r.top, x: e.clientX, y: e.clientY, moved: false };
    dragged.current = false;
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };
  const move = (e: Press<HTMLButtonElement>) => {
    const g = grip.current;
    if (!g) return;
    // a small wobble of the finger is still a press
    if (!g.moved && Math.hypot(e.clientX - g.x, e.clientY - g.y) < 8) return;
    g.moved = true;
    const { x, y } = spot(e);
    setHeld({ x, y });
  };
  const up = (e: Press<HTMLButtonElement>) => {
    if (grip.current?.moved) {
      const { x, y, maxX, maxY } = spot(e);
      const next: Place = { side: x > maxX / 2 ? 'right' : 'left', at: maxY > 0 ? y / maxY : 0 };
      localStorage.setItem(KEY, JSON.stringify(next));
      setPlace(next);
      dragged.current = true;
    }
    grip.current = null;
    setHeld(null);
  };

  return (
    <button
      type="button"
      className="tool-round"
      aria-label={label}
      title={`${label}. Drag to move it.`}
      style={held ? { left: held.x, top: held.y } : { [place.side]: 4, top: `calc((100% - 48px) * ${place.at})` }}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={() => { grip.current = null; setHeld(null); }}
      onClick={() => { if (!dragged.current) onOpen(); dragged.current = false; }}
    >
      <Icon size={20} strokeWidth={1.8} aria-hidden />
      {ink && <i style={{ background: ink }} />}
    </button>
  );
}
