// Plays frames full screen: as slides to present, or as a clickable prototype.
import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Maximize, NotebookText, Flashlight, Smartphone, X } from 'lucide-react';
import { renderCanvas, target } from '../export/exporter';
import { DURATION, entrance, STAGGER } from '../model/motion';
import { slides } from '../model/slides';
import { withDescendants } from '../model/tree';
import { useEditor } from '../store/editor';
import { fail, IconButton } from '../ui/controls';

export function Player({ onClose }: { onClose: () => void }) {
  const [page] = useState(() => useEditor.getState().page());
  const [list] = useState(() => slides(page));
  const [history, setHistory] = useState<string[]>(() => {
    const picked = useEditor.getState().selection.find((i) => list.includes(i));
    return [picked ?? list[0]];
  });
  const [seconds, setSeconds] = useState(0);
  const [hover, setHover] = useState<string | null>(null);
  const [device, setDevice] = useState(false);
  const [notes, setNotes] = useState(false);
  const [spot, setSpot] = useState<{ x: number; y: number } | null>(null);
  const [spotlight, setSpotlight] = useState(false);
  const [size, setSize] = useState({ w: innerWidth, h: innerHeight });
  const dialog = useRef<HTMLDialogElement>(null);
  const holder = useRef<HTMLDivElement>(null);
  const current = history[history.length - 1];
  const frame = page.objects[current];
  const index = list.indexOf(current);
  const go = (id: string) => setHistory((h) => [...h, id]);
  const step = (by: number) => { const next = list[index + by]; if (next) go(next); };

  useEffect(() => {
    if (!dialog.current!.open) dialog.current!.showModal();
    const t = setInterval(() => setSeconds((s) => s + 1), 1000);
    const resize = () => setSize({ w: innerWidth, h: innerHeight });
    addEventListener('resize', resize);
    return () => { clearInterval(t); removeEventListener('resize', resize); };
  }, []);

  // Listens on the window: clicking a hotspot removes the focused button, so the dialog would miss keys.
  const keys = useRef<(e: KeyboardEvent) => void>(() => {});
  keys.current = (e) => {
    // Space and Enter belong to a focused button.
    if (e.key === ' ' && (e.target as HTMLElement).closest('button')) return;
    if (['ArrowRight', 'ArrowDown', 'PageDown', ' '].includes(e.key)) { e.preventDefault(); step(1); }
    if (['ArrowLeft', 'ArrowUp', 'PageUp'].includes(e.key)) { e.preventDefault(); step(-1); }
    if (e.key === 'Home') go(list[0]);
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => keys.current(e);
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, []);

  // A device body needs room around the screen.
  const margin = device ? 48 : 0;
  const scale = Math.min((size.w - 32 - margin) / frame.width, (size.h - 88 - margin - (notes ? size.h * 0.22 : 0)) / frame.height);
  const shown = useRef('');
  useEffect(() => {
    let live = true;
    const t = target(page, `frame:${current}`, [])!;
    const k = Math.max(0.1, scale * devicePixelRatio);
    const moving = matchMedia('(prefers-reduced-motion: reduce)').matches ? []
      : (page.objects[current].children ?? []).filter((i) => page.objects[i].visible && page.objects[i].anim);
    // Animated objects are drawn on their own layers, above everything that stays still.
    const still = { ...page, objects: { ...page.objects } };
    for (const i of moving) still.objects[i] = { ...still.objects[i], visible: false };
    const over = hover ? still.objects[hover] : undefined;
    if (over?.hoverFill) still.objects[over.id] = { ...over, fill: over.hoverFill, gradient: undefined };
    Promise.all([renderCanvas({ ...t, page: still }, k, null), ...moving.map((i) => renderCanvas({ ...t, ids: [i] }, k, null))]).then((layers) => {
      if (!live || !holder.current) return;
      holder.current.replaceChildren(...layers);
      // A resize redraws the same slide; only arriving on it plays the motion.
      if (shown.current === current) return;
      shown.current = current;
      const run = (el: Element, name: Parameters<typeof entrance>[0], delay: number) => {
        const frames = entrance(name);
        if (frames && !matchMedia('(prefers-reduced-motion: reduce)').matches) el.animate(frames, { duration: DURATION, delay, easing: 'ease-out', fill: 'backwards' });
      };
      run(holder.current, page.objects[current].transition, 0);
      moving.forEach((i, n) => run(layers[n + 1], page.objects[i].anim, STAGGER * (n + 1)));
    }, fail);
    return () => { live = false; };
  }, [page, current, scale, hover]);

  const spots = withDescendants(page, [current]).filter((o) => o.visible && (o.hoverFill || (o.link && (o.link === 'back' || list.includes(o.link)))));

  return (
    <dialog ref={dialog} className="player" aria-label="Presentation" onClose={onClose}>
      <div className="player-stage" tabIndex={-1} autoFocus onPointerMove={(e) => spotlight && setSpot({ x: e.clientX, y: e.clientY })}>
        {spotlight && <div className="spotlight" data-testid="spotlight" style={{ '--x': `${spot?.x ?? size.w / 2}px`, '--y': `${spot?.y ?? size.h / 2}px` } as React.CSSProperties} />}
        <div className={`player-frame${device ? (frame.width > frame.height ? ' device wide' : ' device') : ''}`} style={{ width: frame.width * scale, height: frame.height * scale }}>
          <div ref={holder} className="slide-layers" />
          {spots.map((o) => (
            <button key={o.id} type="button" className="hotspot" aria-label={o.text?.content || o.name}
              style={{ left: (o.x - frame.x) * scale, top: (o.y - frame.y) * scale, width: o.width * scale, height: o.height * scale }}
              onPointerEnter={() => o.hoverFill && setHover(o.id)} onPointerLeave={() => setHover(null)}
              onClick={() => o.link && (o.link === 'back' ? setHistory((h) => (h.length > 1 ? h.slice(0, -1) : h)) : go(o.link!))} />
          ))}
        </div>
      </div>
      {notes && <div className="player-notes" aria-label="Speaker notes">{frame.notes || 'No notes for this slide.'}</div>}
      <div className="player-bar">
        <IconButton icon={ChevronLeft} label="Previous slide" disabled={index <= 0} onClick={() => step(-1)} />
        <span>{index + 1} of {list.length} · {frame.name}</span>
        <IconButton icon={ChevronRight} label="Next slide" disabled={index >= list.length - 1} onClick={() => step(1)} />
        <span className="spacer" />
        <span aria-label="Time presenting">{Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}</span>
        <IconButton icon={NotebookText} label="Speaker notes" active={notes} onClick={() => setNotes(!notes)} />
        <IconButton icon={Flashlight} label="Spotlight" active={spotlight} onClick={() => setSpotlight(!spotlight)} />
        <IconButton icon={Smartphone} label="Device frame" active={device} onClick={() => setDevice(!device)} />
        <IconButton icon={Maximize} label="Full screen" onClick={() => void dialog.current!.requestFullscreen?.().catch(() => {})} />
        <IconButton icon={X} label="Stop presenting" onClick={() => dialog.current!.close()} />
      </div>
    </dialog>
  );
}
