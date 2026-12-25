// A writing pad under the text box: what is written by hand arrives as typed words.
import { CornerDownLeft, Delete, Eraser, Space, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { characters, recognize, sampleOf, type Case, type Ink, type Sample } from '../model/handwriting';

const KEY = 'dsketch:hand';
const loadTaught = (): Sample[] => { try { return JSON.parse(localStorage.getItem(KEY) ?? '[]') as Sample[]; } catch { return []; } };

/** The browser's own handwriting recogniser, where the device has one (it also reads joined-up writing). */
type Native = { startDrawing(o: object): { addStroke(s: unknown): void; getPrediction(): Promise<{ text: string }[]>; clear(): void } };
async function nativeRecognizer(): Promise<Native | null> {
  const nav = navigator as Navigator & { createHandwritingRecognizer?: (o: object) => Promise<Native> };
  try { return (await nav.createHandwritingRecognizer?.({ languages: ['en'] })) ?? null; } catch { return null; }
}

async function readNative(engine: Native, strokes: Ink[]): Promise<string[]> {
  const Stroke = (window as unknown as { HandwritingStroke: new () => { addPoint(p: object): void } }).HandwritingStroke;
  const drawing = engine.startDrawing({ alternatives: 4 });
  strokes.forEach((points, n) => {
    const s = new Stroke();
    points.forEach((p, i) => s.addPoint({ x: p.x, y: p.y, t: n * 500 + i * 10 }));
    drawing.addStroke(s);
  });
  return (await drawing.getPrediction()).map((p) => p.text);
}

interface Read { text: string; others: string[]; strokes: Ink[] }

export function HandPad({ onText, onBackspace, onReplace, onClose }: {
  onText: (s: string) => void; onBackspace: () => void; onReplace: (old: string, by: string) => void; onClose: () => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const strokes = useRef<Ink[]>([]);
  const drawing = useRef(false);
  const timer = useRef(0);
  const native = useRef<Native | null>(null);
  const [mode, setMode] = useState<Case>('lower');
  const [last, setLast] = useState<Read | null>(null);
  const [fix, setFix] = useState('');
  const modeRef = useRef(mode);
  modeRef.current = mode;

  const paint = () => {
    const c = canvas.current!, ctx = c.getContext('2d')!;
    const ratio = devicePixelRatio || 1;
    if (c.width !== Math.round(c.clientWidth * ratio)) { c.width = Math.round(c.clientWidth * ratio); c.height = Math.round(c.clientHeight * ratio); }
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, c.clientWidth, c.clientHeight);
    ctx.fillStyle = 'rgba(128,132,148,.35)';
    ctx.fillRect(12, c.clientHeight * 0.78, c.clientWidth - 24, 1);
    ctx.strokeStyle = getComputedStyle(c).color;
    ctx.lineWidth = 3;
    ctx.lineCap = ctx.lineJoin = 'round';
    for (const s of strokes.current) {
      ctx.beginPath();
      s.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
      if (s.length === 1) ctx.lineTo(s[0].x + 0.1, s[0].y);
      ctx.stroke();
    }
  };
  useEffect(() => {
    paint();
    void nativeRecognizer().then((r) => (native.current = r));
    return () => clearTimeout(timer.current);
  }, []);

  const clear = () => { strokes.current = []; paint(); };
  const read = async () => {
    const ink = strokes.current;
    if (!ink.length) return;
    let result = recognize(ink, modeRef.current, loadTaught());
    if (native.current) {
      const [best, ...others] = await readNative(native.current, ink).catch(() => [] as string[]);
      if (best) result = { text: best, others };
    }
    if (strokes.current !== ink) return;
    clear();
    setLast({ ...result, strokes: ink });
    setFix(result.text);
    onText(result.text);
  };

  const point = (e: React.PointerEvent) => {
    const r = canvas.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  /** Puts the right words in, and remembers how these letters were written. */
  const correct = (by: string) => {
    if (!last || !by || by === last.text) return;
    onReplace(last.text, by);
    const letters = characters(last.strokes);
    const chars = by.replace(/\s/g, '').split('');
    if (letters.length === chars.length) {
      const learned = letters.map((l, i) => ({ char: by === by.toLowerCase() ? chars[i].toUpperCase() : chars[i], points: sampleOf(l.strokes) }));
      localStorage.setItem(KEY, JSON.stringify([...loadTaught(), ...learned].slice(-300)));
    }
    setLast({ ...last, text: by });
    setFix(by);
  };

  return createPortal(
    <div className="hand-pad" role="region" aria-label="Writing pad">
      <div className="hand-bar">
        <div className="seg" role="group" aria-label="Letter case">
          {([['lower', 'abc'], ['upper', 'ABC'], ['digits', '123']] as const).map(([v, label]) => (
            <button key={v} type="button" aria-pressed={mode === v} onPointerDown={(e) => e.preventDefault()} onClick={() => setMode(v)}>{label}</button>
          ))}
        </div>
        <span className="spacer" />
        {([[Space, 'Space', () => onText(' ')], [CornerDownLeft, 'New line', () => onText('\n')], [Delete, 'Delete letter', onBackspace], [Eraser, 'Clear pad', clear], [X, 'Close pad', onClose]] as const).map(([Icon, label, run]) => (
          <button key={label} type="button" className="icon-btn" aria-label={label} title={label} onPointerDown={(e) => e.preventDefault()} onClick={run}><Icon size={17} aria-hidden /></button>
        ))}
      </div>
      {last && (
        <div className="hand-fix">
          <input aria-label="Correct the last words" value={fix} onChange={(e) => setFix(e.target.value)} onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter') correct(fix); }} />
          <button type="button" className="btn" disabled={fix === last.text} onClick={() => correct(fix)}>Fix and learn</button>
          {last.others.map((o) => <button key={o} type="button" className="btn chip" onPointerDown={(e) => e.preventDefault()} onClick={() => correct(last.text.slice(0, -1) + o.slice(-1))}>{last.text.slice(0, -1) + o.slice(-1)}</button>)}
        </div>
      )}
      <canvas
        ref={canvas}
        aria-label="Write here"
        onPointerDown={(e) => {
          e.preventDefault();
          clearTimeout(timer.current);
          e.currentTarget.setPointerCapture(e.pointerId);
          drawing.current = true;
          strokes.current = [...strokes.current, [point(e)]];
          paint();
        }}
        onPointerMove={(e) => { if (!drawing.current) return; strokes.current[strokes.current.length - 1].push(point(e)); paint(); }}
        onPointerUp={() => { drawing.current = false; timer.current = window.setTimeout(() => void read(), 900); }}
      />
      <p className="hint">Print letters with a small gap between them, and pause to insert. A pen or finger both work.</p>
    </div>,
    document.body,
  );
}
