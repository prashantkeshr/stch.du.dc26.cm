// Controls that float over the canvas: selection toolbar, quick-add buttons and first-run guidance.
import { useState } from 'react';
import { CopyPlus, Ellipsis, LockOpen, Plus, TextCursorInput, Trash2 } from 'lucide-react';
import { canQuickAdd, type Direction } from '../model/quickAdd';
import { isMind } from '../model/mind';
import { selectionBounds } from '../model/tree';
import type { Obj, Point } from '../model/types';
import { textHeight } from '../render/text';
import * as cmd from '../store/commands';
import { deleteSelection, duplicateSelection, growMind, quickAddShape, toggleFlag, useEditor } from '../store/editor';
import { IconButton } from '../ui/controls';
import { editLabel } from './interaction';
import { FontPicker } from './FontPicker';

export const SWATCHES = ['#1c1d21', '#ffffff', '#2f4fe0', '#1fa6dd', '#1f9d6b', '#e0a526', '#d64545', '#8b5cf6', '#dfe4fb', '#fdf0c2'];

/** The selection in canvas pixels, or null while something else owns the canvas. */
function useSelectionRect() {
  const { selection, view, tool, editing, base, nodes } = useEditor();
  const page = useEditor((s) => s.page());
  if (tool !== 'select' || editing || base || nodes) return null;
  const items = selection.map((i) => page.objects[i]).filter(Boolean);
  const box = items.length ? selectionBounds(page, selection) : null;
  if (!box) return null;
  return {
    items,
    left: (box.x - view.x) * view.zoom, top: (box.y - view.y) * view.zoom,
    width: box.width * view.zoom, height: box.height * view.zoom,
  };
}

const patch = (ids: string[], fn: (o: Obj) => Partial<Obj>) => useEditor.getState().commit((p) => cmd.patch(p, ids, fn));
const LINES = ['line', 'arrow', 'path', 'connector'];

export function SelectionBar({ onMenu }: { onMenu: (p: Point) => void }) {
  const rect = useSelectionRect();
  const width = useEditor((s) => s.size.width);
  const height = useEditor((s) => s.size.height);
  const [picker, setPicker] = useState<'fill' | 'stroke' | null>(null);
  if (!rect) return null;
  const { items } = rect;
  const ids = items.map((o) => o.id);
  const locked = items.some((o) => o.locked);
  const canFill = items.every((o) => !LINES.includes(o.type) && o.type !== 'image' && o.type !== 'group');
  const canStroke = items.every((o) => o.stroke);
  const hasText = items.every((o) => o.text);
  const single = items.length === 1 ? items[0] : null;
  // Clear of the rotate handle and the top quick-add button; below the selection if there is no room.
  const above = rect.top - 112;
  const half = hasText ? 190 : 130;
  // On a short screen there may be room for neither: then the bottom edge, clear of the handles, else the top.
  const below = rect.top + rect.height + 64, edge = height - 46;
  const top = above >= 48 ? above : below <= edge ? below : rect.top + rect.height + 12 <= edge ? edge : 8;
  const resize = (by: number) => patch(ids, (o) => {
    const text = { ...o.text!, size: Math.min(400, Math.max(6, o.text!.size + by)) };
    return o.type === 'text' ? { text, height: textHeight(text, o.width) } : { text };
  });
  const paint = (c: string) => {
    patch(ids, (o) => (picker === 'fill' ? { fill: c, gradient: undefined } : { stroke: { ...o.stroke!, color: c } }));
    setPicker(null);
  };

  return (
    <div className="floatbar" role="toolbar" aria-label="Selection" style={{ left: Math.min(Math.max(rect.left + rect.width / 2, half), width - half), top }}>
      {locked ? (
        <IconButton icon={LockOpen} label="Unlock" onClick={() => toggleFlag('locked')} />
      ) : (
        <>
          {canFill && (
            <button type="button" className="icon-btn" aria-label="Fill colour" title="Fill colour" aria-expanded={picker === 'fill'} onClick={() => setPicker(picker === 'fill' ? null : 'fill')}>
              <span className="dot" style={{ background: items[0].fill ?? 'transparent' }} />
            </button>
          )}
          {canStroke && (
            <button type="button" className="icon-btn" aria-label="Line colour" title="Line colour" aria-expanded={picker === 'stroke'} onClick={() => setPicker(picker === 'stroke' ? null : 'stroke')}>
              <span className="dot ring" style={{ borderColor: items[0].stroke!.color }} />
            </button>
          )}
          {hasText && (
            <>
              <FontPicker label="Font" value={items.every((o) => o.text!.font === items[0].text!.font) ? items[0].text!.font : ''}
                onChange={(font) => patch(ids, (o) => {
                  const text = { ...o.text!, font };
                  return o.type === 'text' ? { text, height: textHeight(text, o.width) } : { text };
                })} />
              <button type="button" className="icon-btn" aria-label="Smaller text" title="Smaller text" onClick={() => resize(-2)}>A−</button>
              <button type="button" className="icon-btn" aria-label="Larger text" title="Larger text" onClick={() => resize(2)}>A+</button>
            </>
          )}
          {single && ['rect', 'ellipse', 'polygon', 'star', 'connector'].includes(single.type) && (
            <IconButton icon={TextCursorInput} label="Edit text" onClick={() => editLabel(single)} />
          )}
          <IconButton icon={CopyPlus} label="Duplicate" onClick={duplicateSelection} />
          <IconButton icon={Trash2} label="Delete" onClick={deleteSelection} />
        </>
      )}
      <IconButton icon={Ellipsis} label="More actions" onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); onMenu({ x: r.left, y: r.bottom + 6 }); }} />
      {picker && !locked && (
        <div className="swatches picker">
          {SWATCHES.map((c) => (
            <button key={c} type="button" className="swatch" style={{ background: c }} aria-label={`${picker === 'fill' ? 'Fill' : 'Line'} ${c}`} onClick={() => paint(c)} />
          ))}
        </div>
      )}
    </div>
  );
}

const SIDES: [Direction, string][] = [['t', 'above'], ['r', 'to the right'], ['b', 'below'], ['l', 'to the left']];

export function QuickAdd() {
  const rect = useSelectionRect();
  if (!rect || rect.items.length !== 1) return null;
  const o = rect.items[0];
  const mind = isMind(o) && !o.locked;
  if (!mind && !canQuickAdd(o)) return null;
  const cx = rect.left + rect.width / 2, cy = rect.top + rect.height / 2;
  const at: Record<Direction, Point> = {
    t: { x: cx, y: rect.top - 60 }, r: { x: rect.left + rect.width + 22, y: cy },
    b: { x: cx, y: rect.top + rect.height + 44 }, l: { x: rect.left - 22, y: cy },
  };
  const add = (side: Direction) => {
    // A mind map arranges itself, so its button simply adds a child.
    const id = mind ? growMind(o.id, 'child') : quickAddShape(o.id, side);
    if (id) editLabel(useEditor.getState().page().objects[id]);
  };
  return (
    <>
      {(mind ? SIDES.filter(([s]) => s === 'r') : SIDES).map(([side, where]) => (
        <button key={side} type="button" className="quick-add" style={{ left: at[side].x, top: at[side].y }}
          aria-label={mind ? 'Add a branch' : `Add connected shape ${where}`} title={mind ? 'Add a branch (Tab)' : `Add connected shape ${where}`} onClick={() => add(side)}>
          <Plus size={13} strokeWidth={2} aria-hidden />
        </button>
      ))}
    </>
  );
}

export function EmptyHint() {
  const empty = useEditor((s) => !s.page().order.length && !s.editing && !s.base);
  if (!empty) return null;
  return (
    <div className="empty-hint">
      <p>Start anywhere</p>
      <p className="keys">Press P to draw, R for a rectangle or N for a sticky note. {/Mac/.test(navigator.platform) ? '⌘' : 'Ctrl+'}K finds everything else.</p>
      <p className="touch">Pick a tool, then drag on the canvas.</p>
    </div>
  );
}

const TIPS = [
  ['Tools are along the edge', 'Hover a tool to see its name and shortcut. Drag on the canvas to use it.'],
  ['Build diagrams quickly', 'Select a shape and press a + beside it to add the next one, already connected.'],
  ['Find anything', 'Press Ctrl+K, or the search button at the top, and type what you want to do.'],
  ['Saved on this device', 'Work saves by itself in this browser. Download the project from the main menu to keep a copy elsewhere.'],
];

// A finger cannot hover or press keys, and on a phone the tools sit at the bottom.
const TOUCH_TIPS = [
  ['Pick a tool', 'Tap a tool, then drag on the canvas. Press and hold the canvas for more actions.'],
  ['Build diagrams quickly', 'Select a shape and tap a + beside it to add the next one, already connected.'],
  ['Find anything', 'Tap the search button at the top and type what you want to do.'],
  TIPS[3],
];

export function Tips({ onClose }: { onClose: () => void }) {
  const [i, setI] = useState(0);
  const [tips] = useState(() => (matchMedia('(pointer: coarse)').matches ? TOUCH_TIPS : TIPS));
  const [title, body] = tips[i];
  const last = i === tips.length - 1;
  return (
    <section className="tour" aria-label="Tips">
      <h3>{title}</h3>
      <p>{body}</p>
      <div className="tour-actions">
        <span>{i + 1} of {tips.length}</span>
        {!last && <button type="button" className="btn" onClick={onClose}>Skip</button>}
        <button type="button" className="btn primary" onClick={() => (last ? onClose() : setI(i + 1))}>{last ? 'Done' : 'Next'}</button>
      </div>
    </section>
  );
}
