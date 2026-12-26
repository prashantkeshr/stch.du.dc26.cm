// Left dock (layers and media), page tabs and minimap.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpRight, ChevronDown, ChevronRight, Circle, Eye, EyeOff, Frame, Group, Image as ImageIcon, Lock, LockOpen,
  Minus, PenLine, Plus, Spline, PenTool, Search, Square, Star, Triangle, Type, X, type LucideIcon,
} from 'lucide-react';
import { pageBounds } from '../model/tree';
import { ITEM_TYPE, LIBRARY, libraryItem, type LibraryItem } from '../model/library';
import { SHAPE_DEFS, shapePath } from '../model/shapes';
import type { ObjType } from '../model/types';
import { browse, CHUNKS, search, type Media, type MediaType } from '../media/senses';
import { drawPage } from '../render/renderer';
import { getImage } from '../storage/assets';
import * as cmd from '../store/commands';
import { addPage, deletePage, switchPage, useEditor } from '../store/editor';
import { IconButton } from '../ui/controls';

const ICONS: Record<ObjType, LucideIcon> = {
  rect: Square, ellipse: Circle, polygon: Triangle, star: Star, line: Minus, arrow: ArrowUpRight,
  path: PenLine, text: Type, image: ImageIcon, frame: Frame, group: Group, connector: Spline, vector: PenTool,
};

export function Layers() {
  const page = useEditor((s) => s.page());
  const selection = useEditor((s) => s.selection);
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [renaming, setRenaming] = useState<string | null>(null);
  const [find, setFind] = useState('');

  const patchOne = (id: string, p: object) => useEditor.getState().commit((pg) => cmd.patch(pg, [id], () => p));

  // Only the rows in view are rendered, so documents with thousands of layers stay responsive.
  const [scroll, setScroll] = useState({ top: 0, height: 800 });
  const [rowHeight] = useState(() => (matchMedia('(pointer: coarse)').matches ? 36 : 28));
  const list = useRef<HTMLUListElement>(null);
  const flat = useMemo(() => {
    const out: { id: string; depth: number; expanded: boolean }[] = [];
    const wanted = find.trim().toLowerCase();
    // Searching looks inside closed groups too, and lists what matches without the nesting.
    if (wanted) {
      for (const o of Object.values(page.objects).reverse())
        if (`${o.name} ${o.text?.content ?? ''} ${o.type}`.toLowerCase().includes(wanted)) out.push({ id: o.id, depth: 0, expanded: false });
      return out;
    }
    const walk = (ids: string[], depth: number) => {
      for (let i = ids.length - 1; i >= 0; i--) {
        const o = page.objects[ids[i]];
        if (!o) continue;
        const expanded = open[o.id] ?? o.type === 'frame';
        out.push({ id: o.id, depth, expanded });
        if (o.children && expanded) walk(o.children, depth + 1);
      }
    };
    walk(page.order, 0);
    return out;
  }, [page, open, find]);
  const selected = useMemo(() => new Set(selection), [selection]);
  useEffect(() => {
    const el = list.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setScroll((v) => ({ ...v, height: el.clientHeight })));
    ro.observe(el);
    return () => ro.disconnect();
  }, [Object.keys(page.objects).length > 0]);
  const from = Math.max(0, Math.floor(scroll.top / rowHeight) - 5);
  const to = Math.min(flat.length, Math.ceil((scroll.top + scroll.height) / rowHeight) + 5);

  const row = ({ id, depth, expanded }: (typeof flat)[number]) => {
      const o = page.objects[id];
      const Icon = ICONS[o.type] ?? Square;
      const label = o.type === 'text' ? o.text!.content.split('\n')[0] || o.name : o.name;
      return (
        <li key={id}>
          <div
            className={`layer${selected.has(id) ? ' selected' : ''}${o.visible ? '' : ' faded'}`}
            style={{ paddingLeft: 6 + depth * 14 }}
            draggable={renaming !== id}
            onDragStart={(e) => e.dataTransfer.setData('text/dsketch-layer', id)}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              const from = e.dataTransfer.getData('text/dsketch-layer');
              if (!from || from === id) return;
              const list = o.parentId ? page.objects[o.parentId].children! : page.order;
              // The list shows top first, so dropping on a row puts the object just above it.
              useEditor.getState().commit((p) => cmd.reparent(p, from, o.parentId, list.indexOf(id) + 1));
            }}
          >
            {o.children ? (
              <button type="button" className="twist" aria-label={expanded ? 'Collapse' : 'Expand'} onClick={() => setOpen({ ...open, [id]: !expanded })}>
                {expanded ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
              </button>
            ) : <span className="twist" />}
            <Icon size={14} strokeWidth={1.6} aria-hidden />
            {renaming === id ? (
              <input
                autoFocus
                aria-label="Layer name"
                defaultValue={o.name}
                onBlur={(e) => { const v = e.target.value.trim(); if (v && v !== o.name) patchOne(id, { name: v }); setRenaming(null); }}
                onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') setRenaming(null); }}
              />
            ) : (
              <button
                type="button"
                className="name"
                onClick={(e) => {
                  const s = useEditor.getState();
                  s.setTool('select');
                  s.select(e.shiftKey || e.ctrlKey || e.metaKey
                    ? selection.includes(id) ? selection.filter((i) => i !== id) : [...selection, id]
                    : [id]);
                }}
                onDoubleClick={() => setRenaming(id)}
              >
                {label}
              </button>
            )}
            <button type="button" className={`flag${o.locked ? ' on' : ''}`} aria-label={o.locked ? `Unlock ${o.name}` : `Lock ${o.name}`} onClick={() => patchOne(id, { locked: !o.locked })}>
              {o.locked ? <Lock size={12} /> : <LockOpen size={12} />}
            </button>
            <button type="button" className={`flag${o.visible ? '' : ' on'}`} aria-label={o.visible ? `Hide ${o.name}` : `Show ${o.name}`} onClick={() => patchOne(id, { visible: !o.visible })}>
              {o.visible ? <Eye size={12} /> : <EyeOff size={12} />}
            </button>
          </div>
        </li>
      );
  };

  if (!Object.keys(page.objects).length) return <p className="empty">Nothing on this page yet. Pick a shape or the pencil and draw on the canvas.</p>;
  return (
    <>
      <input type="search" className="lib-search" aria-label="Search layers" placeholder="Search layers" value={find} onChange={(e) => setFind(e.target.value)} />
      <ul ref={list} className="layers" onScroll={(e) => setScroll({ top: e.currentTarget.scrollTop, height: e.currentTarget.clientHeight })}>
        <li aria-hidden style={{ height: from * rowHeight }} />
        {flat.slice(from, to).map(row)}
        <li aria-hidden style={{ height: (flat.length - to) * rowHeight }} />
      </ul>
      {!flat.length && <p className="empty">No layer matches.</p>}
    </>
  );
}

type Filter = 'all' | MediaType;
const PAGE = 30;

export function MediaPanel({ onInsert }: { onInsert: (m: Media) => Promise<void> }) {
  const [query, setQuery] = useState('');
  const [term, setTerm] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [items, setItems] = useState<Media[]>([]);
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [shown, setShown] = useState(PAGE);
  const [busy, setBusy] = useState<string | null>(null);
  const [chunk] = useState(() => Math.floor(Math.random() * CHUNKS));
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let live = true;
    setState('loading');
    setShown(PAGE);
    (term ? search(term) : browse(chunk)).then(
      (r) => { if (live) { setItems(r); setState('ready'); } },
      () => { if (live) setState('error'); },
    );
    return () => { live = false; };
  }, [term, chunk, retry]);

  const list = items.filter((m) => filter === 'all' || m.type === filter);
  return (
    <div className="media">
      <form className="search" onSubmit={(e) => { e.preventDefault(); setTerm(query); }}>
        <Search size={14} aria-hidden />
        <input aria-label="Search Senses" placeholder="Search: nature, icon, city" value={query} onChange={(e) => setQuery(e.target.value)} />
        {query && <button type="button" aria-label="Clear search" onClick={() => { setQuery(''); setTerm(''); }}><X size={13} /></button>}
      </form>
      <div className="seg" role="group" aria-label="Media type">
        {(['all', 'photo', 'vector', 'illustration'] as const).map((f) => (
          <button key={f} type="button" aria-pressed={filter === f} onClick={() => { setFilter(f); setShown(PAGE); }}>
            {f === 'all' ? 'All' : f === 'photo' ? 'Photos' : f === 'vector' ? 'Vector art' : 'Illustr.'}
          </button>
        ))}
      </div>
      <div className="media-scroll">
        {state === 'loading' && <p className="empty">Loading from Senses…</p>}
        {state === 'error' && (
          <p className="empty">Senses could not be reached. Check your connection.<br /><button type="button" className="btn" onClick={() => setRetry(retry + 1)}>Try again</button></p>
        )}
        {state === 'ready' && !list.length && <p className="empty">No {filter === 'all' ? 'media' : filter} tagged “{term}”. Try a single word such as “flower” or “background”.</p>}
        {state === 'ready' && (
          <div className="media-grid">
            {list.slice(0, shown).map((m) => (
              <button
                key={m.id}
                type="button"
                title={`${m.title}${m.creator ? ` by ${m.creator}` : ''}`}
                className={busy === m.id ? 'busy' : ''}
                disabled={busy !== null}
                onClick={async () => { setBusy(m.id); await onInsert(m); setBusy(null); }}
              >
                <img src={m.thumb} alt={m.title} loading="lazy" referrerPolicy="no-referrer" />
              </button>
            ))}
          </div>
        )}
        {state === 'ready' && list.length > shown && <button type="button" className="btn more" onClick={() => setShown(shown + PAGE)}>Show more</button>}
      </div>
      <p className="hint foot">
        Media from <a href="https://senses.dhurta.org" target="_blank" rel="noreferrer noopener">Senses</a>, Pixabay Content License.
        Vector art is inserted as a PNG image.
      </p>
    </div>
  );
}

export function PageTabs() {
  const pages = useEditor((s) => s.doc.pages);
  const active = useEditor((s) => s.doc.activePageId);
  const [renaming, setRenaming] = useState<string | null>(null);
  return (
    <div className="page-tabs" role="tablist" aria-label="Pages">
      {pages.map((p) => (
        <div key={p.id} className={`tab${p.id === active ? ' on' : ''}`}>
          {renaming === p.id ? (
            <input autoFocus aria-label="Page name" defaultValue={p.name}
              onBlur={(e) => {
                const name = e.target.value.trim();
                if (name && name !== p.name) useEditor.getState().commitDoc((d) => ({ ...d, pages: d.pages.map((x) => (x.id === p.id ? { ...x, name } : x)) }));
                setRenaming(null);
              }}
              onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} />
          ) : (
            <button type="button" role="tab" aria-selected={p.id === active} title="Double-click to rename" onClick={() => switchPage(p.id)} onDoubleClick={() => setRenaming(p.id)}>
              {p.name}
            </button>
          )}
          {p.id === active && pages.length > 1 && (
            <button type="button" className="close" aria-label={`Delete ${p.name}`} title="Delete page (undoable)" onClick={() => deletePage(p.id)}><X size={11} /></button>
          )}
        </div>
      ))}
      <IconButton icon={Plus} label="Add page" onClick={addPage} />
    </div>
  );
}

export function Minimap() {
  const ref = useRef<HTMLCanvasElement>(null);
  const scale = useRef({ k: 1, x: 0, y: 0 });
  useEffect(() => {
    let queued = 0;
    const draw = () => {
      queued = 0;
      const c = ref.current;
      if (!c) return;
      const { view, size } = useEditor.getState();
      const page = useEditor.getState().page();
      const port = { x: view.x, y: view.y, width: size.width / view.zoom, height: size.height / view.zoom };
      const content = pageBounds(page);
      const x = Math.min(port.x, content?.x ?? port.x), y = Math.min(port.y, content?.y ?? port.y);
      const w = Math.max(port.x + port.width, content ? content.x + content.width : -Infinity) - x;
      const h = Math.max(port.y + port.height, content ? content.y + content.height : -Infinity) - y;
      const k = Math.min(c.width / w, c.height / h);
      const ox = x - (c.width / k - w) / 2, oy = y - (c.height / k - h) / 2;
      scale.current = { k, x: ox, y: oy };
      const ctx = c.getContext('2d')!;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, c.width, c.height);
      ctx.setTransform(k, 0, 0, k, -ox * k, -oy * k);
      drawPage(ctx, page, { image: getImage });
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.strokeStyle = '#c0164a';
      ctx.lineWidth = 2;
      ctx.strokeRect((port.x - ox) * k, (port.y - oy) * k, port.width * k, port.height * k);
    };
    const request = () => (queued ||= window.setTimeout(draw, 80));
    request();
    const unsub = useEditor.subscribe((s, p) => (s.doc !== p.doc || s.view !== p.view || s.size !== p.size) && request());
    return () => { unsub(); clearTimeout(queued); };
  }, []);
  const go = useCallback((e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.type !== 'pointerdown' && !e.buttons) return;
    const c = e.currentTarget, r = c.getBoundingClientRect();
    const { k, x, y } = scale.current;
    const { view, size, setView } = useEditor.getState();
    setView({
      x: x + ((e.clientX - r.left) * (c.width / r.width)) / k - size.width / (2 * view.zoom),
      y: y + ((e.clientY - r.top) * (c.height / r.height)) / k - size.height / (2 * view.zoom),
    });
  }, []);
  return <canvas ref={ref} className="minimap" width={360} height={240} aria-label="Minimap" onPointerDown={go} onPointerMove={go} />;
}

function Preview({ item }: { item: LibraryItem }) {
  const k = Math.min(40 / item.w, 28 / item.h);
  const w = item.w * k, h = item.h * k, x = (44 - w) / 2, y = (32 - h) / 2;
  const shape = item.over?.shape;
  const d = shape && SHAPE_DEFS[shape] ? shapePath(shape, x, y, w, h)
    : item.type === 'polygon' ? `M22 ${y}L${x + w} 16L22 ${y + h}L${x} 16Z` : null;
  return (
    <svg width="44" height="32" viewBox="0 0 44 32" fill="none" stroke="currentColor" strokeWidth="1.2" aria-hidden>
      {d ? <path d={d} />
        : item.type === 'ellipse' ? <ellipse cx="22" cy="16" rx={w / 2} ry={h / 2} />
        : <rect x={x} y={y} width={w} height={h} rx={Math.min((item.over?.radius ?? 0) * k, h / 2)} />}
    </svg>
  );
}

/** A list of ids kept in this browser. */
const stored = (key: string): string[] => {
  try { const v: unknown = JSON.parse(localStorage.getItem(key) ?? '[]'); return Array.isArray(v) ? v.filter((i): i is string => typeof i === 'string') : []; }
  catch { return []; }
};

export function LibraryPanel({ onInsert, onComponent }: { onInsert: (item: LibraryItem) => void; onComponent: (id: string) => void }) {
  const pages = useEditor((s) => s.doc.pages);
  const components = useMemo(() => pages.flatMap((p) => Object.values(p.objects).filter((o) => o.component)), [pages]);
  const [query, setQuery] = useState('');
  const [favourites, setFavourites] = useState(() => stored('dsketch:fav'));
  const [recent, setRecent] = useState(() => stored('dsketch:recent-shapes'));
  const keep = (key: string, ids: string[]) => { localStorage.setItem(key, JSON.stringify(ids)); return ids; };
  const toggle = (id: string) => setFavourites(keep('dsketch:fav', favourites.includes(id) ? favourites.filter((i) => i !== id) : [...favourites, id]));
  const remember = (id: string) => setRecent(keep('dsketch:recent-shapes', [id, ...recent.filter((i) => i !== id)].slice(0, 6)));
  const pick = (title: string, ids: string[]) => ({ title, items: ids.map(libraryItem).filter(Boolean) });
  const q = query.trim().toLowerCase();
  const groups = (q
    ? LIBRARY.map((g) => ({ title: g.title, items: g.items.filter((i) => `${i.name} ${g.title}`.toLowerCase().includes(q)) }))
    : [pick('Favourites', favourites), pick('Recently used', recent), ...LIBRARY]
  ).filter((g) => g.items.length);
  return (
    <div className="panel-scroll library">
      <section>
        <h3>Components</h3>
        {components.map((c) => (
          <button type="button" className="btn" key={c.id} onClick={() => onComponent(c.id)} title="Add a linked copy">{c.name}</button>
        ))}
        {!components.length && <p className="hint">Select objects and choose “Create component” to reuse them.</p>}
      </section>
      <input className="lib-search" type="search" aria-label="Search shapes" placeholder="Search shapes" value={query} onChange={(e) => setQuery(e.target.value)} />
      {groups.map((group) => (
        <section key={group.title}>
          <h3>{group.title}</h3>
          <div className="lib-grid">
            {group.items.map((item) => (
              <div className="lib-cell" key={item.id}>
                <button type="button" draggable onDragStart={(e) => e.dataTransfer.setData(ITEM_TYPE, item.id)}
                  onClick={() => { remember(item.id); onInsert(item); }} title={`Add ${item.name.toLowerCase()}, or drag it onto the canvas`}>
                  <Preview item={item} />
                  <span>{item.name}</span>
                </button>
                <button type="button" className={`fav${favourites.includes(item.id) ? ' on' : ''}`} aria-pressed={favourites.includes(item.id)}
                  aria-label={`Favourite ${item.name}`} title="Favourite" onClick={() => toggle(item.id)}>
                  <Star size={11} aria-hidden />
                </button>
              </div>
            ))}
          </div>
        </section>
      ))}
      {!groups.length && <p className="hint">No shape matches “{query}”.</p>}
      <p className="hint">Join items with the Connector tool (C).</p>
    </div>
  );
}
