import { useEffect, useRef, useState, type ReactNode } from 'react';
import { X, type LucideIcon } from 'lucide-react';
import { evaluate } from '../model/design';
import { t } from '../model/packs';

export function IconButton({ icon: Icon, label, keys, active, ...rest }: {
  icon: LucideIcon; label: string; keys?: string; active?: boolean;
} & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      className={`icon-btn${active ? ' active' : ''}`}
      aria-label={t(label)}
      aria-pressed={active}
      title={keys ? `${t(label)}  (${keys})` : t(label)}
      {...rest}
    >
      <Icon size={17} strokeWidth={1.6} aria-hidden />
    </button>
  );
}

export function Dialog({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current!;
    if (!d.open) d.showModal();
  }, []);
  return (
    <dialog ref={ref} aria-label={title} className={wide ? 'wide' : ''} onClose={onClose} onClick={(e) => e.target === ref.current && onClose()}>
      <header>
        <h2>{title}</h2>
        <IconButton icon={X} label="Close" onClick={onClose} />
      </header>
      <div className="dialog-body">{children}</div>
    </dialog>
  );
}

/** Popover menu anchored to a point; closes on outside click or Escape. */
export function Menu({ at, onClose, children }: { at: { x: number; y: number }; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState(at);
  // Focus goes back to whatever opened the menu, so keyboard users are not dropped at the top of the page.
  const [from] = useState(() => document.activeElement as HTMLElement | null);
  useEffect(() => () => {
    if (from?.isConnected && (document.activeElement === document.body || !document.activeElement)) from.focus();
  }, [from]);
  useEffect(() => {
    const el = ref.current!;
    const r = el.getBoundingClientRect();
    setPos({ x: Math.max(8, Math.min(at.x, innerWidth - r.width - 8)), y: Math.max(8, Math.min(at.y, innerHeight - r.height - 8)) });
    el.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus();
    const out = (e: PointerEvent) => !el.contains(e.target as Node) && onClose();
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.stopPropagation(); onClose(); }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        e.stopPropagation();
        const items = [...el.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')];
        const i = items.indexOf(document.activeElement as HTMLButtonElement);
        items[(i + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length]?.focus();
      }
    };
    addEventListener('pointerdown', out, true);
    addEventListener('keydown', key, true);
    return () => {
      removeEventListener('pointerdown', out, true);
      removeEventListener('keydown', key, true);
    };
  }, [at, onClose]);
  return (
    <div ref={ref} className="menu" role="menu" style={{ left: pos.x, top: pos.y }} onClick={(e) => (e.target as HTMLElement).closest('button') && onClose()}>
      {children}
    </div>
  );
}

export function Item({ icon: Icon, label, keys, ...rest }: { icon?: LucideIcon; label: string; keys?: string } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" role="menuitem" {...rest}>
      {Icon ? <Icon size={15} strokeWidth={1.6} aria-hidden /> : <span />}
      <span>{t(label)}</span>
      {keys && <kbd>{keys}</kbd>}
    </button>
  );
}

export type ThemeName = 'light' | 'dark' | 'system';
export function useTheme(): [ThemeName, (t: ThemeName) => void] {
  const [theme, set] = useState<ThemeName>(() => (localStorage.getItem('dsketch:theme') as ThemeName) || 'system');
  useEffect(() => {
    const mq = matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      document.documentElement.dataset.theme = theme === 'dark' || (theme === 'system' && mq.matches) ? 'dark' : 'light';
    };
    apply();
    localStorage.setItem('dsketch:theme', theme);
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, [theme]);
  return [theme, set];
}

export interface ToastAction { label: string; run: () => void }
let notify: (m: string, action?: ToastAction) => void = () => {};
export const toast = (message: string, action?: ToastAction) => notify(message, action);
export const fail = (e: unknown) => toast(e instanceof Error ? e.message : String(e));
export function Toasts() {
  const [msg, setMsg] = useState<{ text: string; action?: ToastAction } | null>(null);
  useEffect(() => {
    let t = 0;
    notify = (text, action) => {
      setMsg({ text, action });
      clearTimeout(t);
      // Longer when there is something to press.
      t = window.setTimeout(() => setMsg(null), action ? 9000 : 4500);
    };
  }, []);
  return (
    <div className="toast" role="status" aria-live="polite" hidden={!msg}>
      {msg?.text}
      {msg?.action && <button type="button" onClick={() => { msg.action!.run(); setMsg(null); }}>{msg.action.label}</button>}
    </div>
  );
}

/** Number field that commits on blur or Enter and supports arrow-key stepping. */
export function NumberField({ label, value, onChange, step = 1, min = -1e6, max = 1e6, suffix }: {
  label: string; value: number; onChange: (v: number) => void; step?: number; min?: number; max?: number; suffix?: string;
}) {
  const shown = String(Math.round(value * 100) / 100);
  const [draft, setDraft] = useState<string | null>(null);
  const commit = (raw: string) => {
    setDraft(null);
    // Sums such as 200/3 are worked out.
    const v = evaluate(raw);
    if (v !== null && raw !== shown) onChange(clamp(v));
  };
  const clamp = (v: number) => Math.min(max, Math.max(min, v));
  // Dragging the name sideways changes the value; one step for every few pixels.
  const scrub = useRef<{ x: number; from: number; to: number } | null>(null);
  return (
    <label className="field">
      <span className="scrub" title="Drag to change"
        onPointerDown={(e) => { e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); scrub.current = { x: e.clientX, from: value, to: value }; }}
        onPointerMove={(e) => { const s = scrub.current; if (s) { s.to = clamp(Math.round((s.from + Math.round((e.clientX - s.x) / 4) * step) * 100) / 100); setDraft(String(s.to)); } }}
        onPointerUp={() => { const s = scrub.current; scrub.current = null; setDraft(null); if (s && s.to !== s.from) onChange(s.to); }}
        onPointerCancel={() => { scrub.current = null; setDraft(null); }}>{label}</span>
      <input
        inputMode="text" aria-label={label}
        value={draft ?? shown}
        onFocus={(e) => e.target.select()}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={(e) => draft !== null && commit(e.target.value)}
        onKeyDown={(e) => {
          // Leaving the field commits it and gives the keyboard back to the canvas.
          if (e.key === 'Enter') e.currentTarget.blur();
          if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
            e.preventDefault();
            const v = value + (e.key === 'ArrowUp' ? step : -step) * (e.shiftKey ? 10 : 1);
            setDraft(null);
            onChange(Math.min(max, Math.max(min, Math.round(v * 100) / 100)));
          }
        }}
      />
      {suffix && <i>{suffix}</i>}
    </label>
  );
}
