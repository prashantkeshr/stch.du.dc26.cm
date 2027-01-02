import { PictureColours } from './PictureColours';
import { clipToBelow } from '../model/sketch';
import { Retouch } from './Retouch';
import { SizeDialog } from './SizeDialog';
import { WarpDialog } from './WarpDialog';
import { SYMMETRIES, type Symmetry } from '../model/symmetry';
import { viewCenter } from './Canvas';
import { insertSvgShapes } from '../store/editor';
import { db } from '../storage/db';
import { AlignJustify,
  AlignCenterHorizontal, AlignCenterVertical, AlignEndHorizontal, AlignEndVertical, AlignHorizontalDistributeCenter,
  AlignStartHorizontal, AlignStartVertical, AlignVerticalDistributeCenter, AlignLeft, AlignCenter, AlignRight,
  FlipHorizontal2, FlipVertical2, Italic, Underline, Ban, Pipette,
} from 'lucide-react';
import { AddFontButton, FontPicker } from './FontPicker';
import { selectionBounds, topLevel } from '../model/tree';
import type { Obj, TextStyle } from '../model/types';
import { textHeight } from '../render/text';
import * as cmd from '../store/commands';
import { useEditor } from '../store/editor';
import { useEffect, useRef, useCallback, useState } from 'react';
import { ADJUSTMENTS, FILTERS, setCrop } from '../model/image';
import { cutOutBackground } from './imageActions';
import { fail, IconButton, NumberField, toast } from '../ui/controls';
import { SWATCHES } from './Overlays';
import { DevelopDialog } from './DevelopDialog';
import { fillWithPicture, replacePicture } from './imageActions';
import { ColourPanel } from './ColourPanel';
import { ShapeExtras } from './ShapeExtras';
import { ratioCrop } from '../model/collage';

const SHADOWS: Record<string, { x: number; y: number; blur: number; color: string }> = {
  Soft: { x: 0, y: 8, blur: 24, color: '#10121e38' }, Lifted: { x: 0, y: 24, blur: 60, color: '#10121e4d' }, Hard: { x: 8, y: 8, blur: 0, color: '#10121e' },
  Long: { x: 40, y: 40, blur: 8, color: '#10121e40' }, Glow: { x: 0, y: 0, blur: 32, color: '#2f4fe0' },
};
import { curvePreset, flipObjects, type CurveName } from '../model/design';
import { ScanDialog } from './ScanDialog';
import { FramePanel, AutoLayoutPanel, ColumnGridPanel, LinkPanel, PinPanel, StylesPanel, TypeStyles, VariantPanel } from './DesignPanels';
import { HEADS } from '../model/connect';
import { BRUSHES } from '../model/stroke';
import { ENTRANCES, TRANSITIONS } from '../model/motion';
import { safeUrl } from '../model/links';
import { parseRows, resizeTable, tableObject } from '../model/table';
import { BLENDS, type Page } from '../model/types';
import { applyShape, bendTextOntoPath, maskSelection, detachInstance, editPath, makeComponent, runBoolean, autoLayout, growMind, recognizeStroke, tidyMind } from '../store/editor';
import { isMind } from '../model/mind';
import { BOOLEAN_OPS, booleanOperands } from '../model/boolean';
import { cssFor } from '../export/css';
import { defaultGradient } from '../model/gradient';
import { PAPER_STYLES, PATTERNS, type PaperKind, type PatternKind } from '../model/patterns';
import { toPath } from '../model/path';
import type { Gradient } from '../model/types';
import type { Conn, Head } from '../model/types';
import { PAPER } from './Canvas';

const commit = (ids: string[], fn: (o: Obj) => Partial<Obj>) => useEditor.getState().commit((p) => cmd.patch(p, ids, fn));

const RECENT = 'dsketch:recent-colours';
function recentColours(): string[] {
  try { const v: unknown = JSON.parse(localStorage.getItem(RECENT) ?? '[]'); return Array.isArray(v) ? v.filter((c): c is string => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c)) : []; }
  catch { return []; }
}
const rememberColour = (c: string) => localStorage.setItem(RECENT, JSON.stringify([c, ...recentColours().filter((x) => x !== c)].slice(0, 8)));

export function ColorRow({ label, value, onChange, allowNone = true, preview }: {
  label: string; value: string | null; onChange: (c: string | null) => void; allowNone?: boolean;
  /** shows a colour on the board while the pointer rests on its swatch */
  preview?: (c: string) => (page: Page) => Page;
}) {
  const [more, setMore] = useState(false);
  const looking = useRef(false);
  const stop = () => { if (looking.current) { looking.current = false; useEditor.getState().cancel(); } };
  const look = (c: string) => {
    const s = useEditor.getState();
    // Never on touch, and never in the middle of a drag that owns the preview.
    if (!preview || (!looking.current && s.base) || !matchMedia('(hover: hover)').matches) return;
    if (!looking.current) { s.begin(); looking.current = true; }
    useEditor.getState().preview(preview(c));
  };
  useEffect(() => stop, []);
  const hex = value && /^#[0-9a-f]{6}$/i.test(value) ? value : '#000000';
  const recent = recentColours().filter((c) => !SWATCHES.includes(c));
  const choose = (c: string) => { rememberColour(c); onChange(c); };
  const Dropper = (window as unknown as { EyeDropper?: new () => { open(): Promise<{ sRGBHex: string }> } }).EyeDropper;
  return (
    <div className="color-row">
      <span className="row-label">{label}</span>
      <div className="swatches">
        {allowNone && (
          <button type="button" className={`swatch none${value === null ? ' on' : ''}`} aria-label={`${label}: none`} title="None" onClick={() => onChange(null)}>
            <Ban size={12} aria-hidden />
          </button>
        )}
        {SWATCHES.map((c) => (
          <button key={c} type="button" className={`swatch${value === c ? ' on' : ''}`} style={{ background: c }} aria-label={`${label} ${c}`} onPointerEnter={() => look(c)} onPointerLeave={stop} onClick={() => { stop(); onChange(c); }} />
        ))}
        {/* uncontrolled and committed on close, so dragging the picker is one undo step */}
        <input
          key={hex}
          type="color"
          className="swatch custom"
          aria-label={`${label}: custom colour`}
          title="Custom colour"
          defaultValue={hex}
          onBlur={(e) => e.target.value !== hex && choose(e.target.value)}
        />
        {Dropper && (
          <button type="button" className="swatch dropper" aria-label={`${label}: pick from screen`} title="Pick a colour from the screen"
            onClick={() => { new Dropper().open().then((r) => choose(r.sRGBHex), () => {}); }}>
            <Pipette size={11} aria-hidden />
          </button>
        )}
        <button type="button" className="swatch more" aria-label={`${label}: more colours`} title="More colours" aria-expanded={more} onClick={() => setMore(!more)}>+</button>
        {recent.map((c) => (
          <button key={c} type="button" className={`swatch${value === c ? ' on' : ''}`} style={{ background: c }} aria-label={`${label} recent ${c}`} title={`Recent ${c}`} onClick={() => choose(c)} />
        ))}
      </div>
      {more && <ColourPanel label={label} value={value} onChange={choose} />}
    </div>
  );
}

export function Inspector() {
  const selection = useEditor((s) => s.selection);
  const page = useEditor((s) => s.page());
  const tool = useEditor((s) => s.tool);
  const sel = selection.map((i) => page.objects[i]).filter(Boolean);

  if (tool === 'pencil' || tool === 'highlighter') return <PenPanel />;
  if (tool === 'eraser') return <EraserPanel />;
  if (!sel.length) return <PagePanel />;

  const ids = sel.map((o) => o.id);
  const first = sel[0];
  const box = selectionBounds(page, ids)!;
  const all = (t: Obj['type'][]) => sel.every((o) => t.includes(o.type));
  const setBox = (next: Partial<typeof box>) => {
    const s = useEditor.getState();
    const roots = topLevel(page, ids);
    if (sel.length === 1 && first.type !== 'group') return commit(ids, () => next);
    const to = { ...box, ...next };
    s.commit((p) => next.width === undefined && next.height === undefined
      ? cmd.move(p, roots, to.x - box.x, to.y - box.y) : cmd.scaleTo(p, roots, box, to));
  };
  const own = sel.length === 1 && first.type !== 'group' ? first : box;
  const linear = all(['line', 'arrow', 'path', 'connector']);
  const locked = sel.every((o) => o.meta?.lockRatio === true);
  const flip = (axis: 'x' | 'y') => useEditor.getState().commit((p) => flipObjects(p, ids, axis));
  const hasPaint = !sel.some((o) => o.type === 'group');

  return (
    <div className="panel-scroll">
      <section>
        <h3>{sel.length === 1 ? first.name : `${sel.length} objects`}</h3>
        <div className="grid-2">
          <NumberField label="X" value={own.x} onChange={(x) => setBox({ x })} />
          <NumberField label="Y" value={own.y} onChange={(y) => setBox({ y })} />
          <NumberField label="W" value={own.width} min={1} onChange={(width) => setBox(locked ? { width, height: (own.height * width) / own.width } : { width })} />
          <NumberField label="H" value={own.height} min={1} onChange={(height) => setBox(locked ? { height, width: (own.width * height) / own.height } : { height })} />
          {sel.length === 1 && first.type !== 'group' && (
            <NumberField label="Angle" suffix="°" value={first.rotation} onChange={(rotation) => commit(ids, () => ({ rotation: ((rotation % 360) + 360) % 360 }))} />
          )}
          <NumberField label="Opacity" suffix="%" min={0} max={100} step={5} value={first.opacity * 100} onChange={(v) => commit(ids, () => ({ opacity: v / 100 }))} />
        </div>
        <label className="check"><input type="checkbox" checked={locked} onChange={(e) => commit(ids, (o) => ({ meta: { ...o.meta, lockRatio: e.target.checked || undefined } }))} />Lock proportions</label>
        {sel.length === 1 && <label className="check"><input type="checkbox" checked={!!sel[0].clipTo} onChange={() => useEditor.getState().commit((p) => clipToBelow(p, sel[0].id))} />Clip to the layer below</label>}
        {sel.some((o) => o.cuts) && <button type="button" className="btn" onClick={() => commit(ids, () => ({ cuts: undefined }))}>Restore erased parts</button>}
        {!all(['image']) && (
          <div className="btn-row">
            <button type="button" className="btn" onClick={() => flip('x')}>Flip sideways</button>
            <button type="button" className="btn" onClick={() => flip('y')}>Flip upside down</button>
          </div>
        )}
      </section>

      <section>
        <h3>Arrange</h3>
        <div className="btn-row">
          {([['left', AlignStartVertical, 'Align left'], ['centerX', AlignCenterVertical, 'Align centre'], ['right', AlignEndVertical, 'Align right'],
            ['top', AlignStartHorizontal, 'Align top'], ['centerY', AlignCenterHorizontal, 'Align middle'], ['bottom', AlignEndHorizontal, 'Align bottom']] as const).map(([how, icon, label]) => (
            <IconButton key={how} icon={icon} label={label} disabled={sel.length < 2 && !first.parentId}
              onClick={() => useEditor.getState().commit((p) => cmd.align(p, ids, how))} />
          ))}
          <IconButton icon={AlignHorizontalDistributeCenter} label="Distribute horizontally" disabled={sel.length < 3} onClick={() => useEditor.getState().commit((p) => cmd.distribute(p, ids, 'x'))} />
          <IconButton icon={AlignVerticalDistributeCenter} label="Distribute vertically" disabled={sel.length < 3} onClick={() => useEditor.getState().commit((p) => cmd.distribute(p, ids, 'y'))} />
        </div>
      </section>

      {all(['text']) && <TextPanel sel={sel} />}
      {sel.every((o) => o.text && o.type !== 'text') && <TextPanel sel={sel} label />}
      {sel.length === 1 && isMind(first) && (
        <section>
          <h3>Mind map</h3>
          <div className="row">
            <button type="button" className="btn" onClick={() => growMind(first.id, 'child')}>Add child</button>
            <button type="button" className="btn" onClick={() => growMind(first.id, 'sibling')}>Add sibling</button>
            <button type="button" className="btn" onClick={() => tidyMind(first.id)}>Tidy</button>
          </div>
          <p className="hint">Tab adds a child, Enter a sibling.</p>
        </section>
      )}
      {sel.length === 1 && sel[0].meta?.slot === true && sel[0].type !== 'image' && <section><PicturePick id={sel[0].id} label="Choose picture" /></section>}
      {sel.filter((o) => !o.conn).length > 1 && <LayoutSection />}
      {sel.every((o) => ['rect', 'ellipse', 'polygon', 'star', 'vector', 'frame'].includes(o.type)) && <><GradientPanel o={first} ids={ids} /><PatternPanel o={first} ids={ids} /></>}
      {booleanOperands(page, ids) && (
        <section>
          <h3>Combine shapes</h3>
          <div className="row">
            {BOOLEAN_OPS.map(([op, name]) => (
              <button type="button" className="btn" key={op} onClick={() => {
                runBoolean(op).then((ok) => { if (!ok) toast('Those shapes leave nothing to keep.'); }, () => toast('The shapes could not be combined.'));
              }}>{name}</button>
            ))}
          </div>
        </section>
      )}
      {sel.length === 1 && !first.locked && !first.sourceId && toPath(first) && (
        <section>
          <button type="button" className="btn" onClick={() => editPath(first.id)}>{first.type === 'vector' ? 'Edit nodes' : 'Convert to path'}</button>
        </section>
      )}
      <ComponentPanel sel={sel} />
      {all(['connector']) && <ConnectorPanel o={first} ids={ids} />}
      {sel.length === 1 && first.table && <TablePanel o={first} />}
      {sel.length === 1 && !first.conn && !first.media && (
        <section>
          <label className="field">
            <span>Web link</span>
            <input key={first.id + (first.url ?? '')} aria-label="Web link" placeholder="example.com" defaultValue={first.url ?? ''}
              onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
              onBlur={(e) => {
                const text = e.target.value.trim(), url = text ? safeUrl(text) : undefined;
                if (url === null) return toast('Enter a web or email address.');
                if (url !== first.url) commit(ids, () => ({ url }));
              }} />
          </label>
        </section>
      )}
      {sel.every((o) => ['rect', 'ellipse', 'polygon', 'star', 'vector', 'line', 'arrow'].includes(o.type) && !o.shape && !o.table) && (
        <section>
          <label className="check"><input type="checkbox" checked={!!first.rough} onChange={(e) => commit(ids, () => ({ rough: e.target.checked || undefined }))} />Hand-drawn outline</label>
        </section>
      )}
      {sel.length === 1 && first.type === 'frame' && <AutoLayoutPanel o={first} />}
      {sel.length === 1 && first.type === 'frame' && <ColumnGridPanel o={first} />}
      {sel.length === 1 && first.type === 'frame' && <FramePanel o={first} />}
      {sel.length === 1 && !first.conn && <LinkPanel o={first} />}
      {sel.length === 1 && page.objects[first.parentId ?? '']?.type === 'frame' && !page.objects[first.parentId!].layout && <PinPanel o={first} />}
      {sel.every((o) => o.text && !o.table) && <TypeStyles sel={sel} />}
      {sel.length === 1 && first.type === 'frame' && <MotionPanel o={first} field="transition" label="Slide transition" choices={TRANSITIONS} />}
      {sel.every((o) => page.objects[o.parentId ?? '']?.type === 'frame') && <MotionPanel o={first} ids={ids} field="anim" label="Entrance on slide" choices={ENTRANCES} />}
      {hasPaint && !linear && !all(['image']) && <StylesPanel sel={sel} />}
      {sel.length === 1 && first.type !== 'group' && first.type !== 'connector' && <CssPanel o={first} />}
      <EffectsPanel o={first} ids={ids} />
      {sel.length === 2 && sel.some((o) => o.type === 'text') && (
        <section>
          <button type="button" className="btn" onClick={() => { if (!bendTextOntoPath()) toast('Select one text and one line or shape.'); }}>Put text on path</button>
        </section>
      )}
      {sel.length === 1 && first.curve && (
        <section><button type="button" className="btn" onClick={() => commit(ids, (o) => ({ curve: undefined, height: textHeight(o.text!, o.width) }))}>Straighten text</button></section>
      )}
      {sel.length === 1 && first.type === 'path' && !first.highlight && (
        <section>
          <button type="button" className="btn" onClick={() => {
            const found = recognizeStroke(first.id);
            if (found) applyShape(found);
            else toast('This stroke does not look like a supported shape.');
          }}>Convert to shape</button>
        </section>
      )}

      {all(['image']) && <ImagePanel o={first} ids={ids} />}

      {hasPaint && !linear && !all(['image']) && (
        <section>
          <ColorRow label={all(['text']) ? 'Text colour' : 'Fill'} value={first.fill} allowNone={!all(['text'])} preview={(fill) => (p) => cmd.patch(p, ids, () => ({ fill }))} onChange={(fill) => commit(ids, () => ({ fill }))} />
        </section>
      )}

      {hasPaint && !all(['text']) && !all(['image']) && (
        <section>
          <ColorRow label="Stroke" value={first.stroke?.color ?? null} allowNone={!linear}
            onChange={(c) => commit(ids, (o) => ({ stroke: c ? { width: 2, dash: 'solid', ...o.stroke, color: c } : null }))} />
          {first.stroke && (
            <div className="grid-2">
              <NumberField label="Width" min={0} max={200} value={first.stroke.width} onChange={(width) => commit(ids, (o) => ({ stroke: o.stroke && { ...o.stroke, width } }))} />
              <label className="field">
                <span>Line</span>
                <select value={first.stroke.dash} onChange={(e) => commit(ids, (o) => ({ stroke: o.stroke && { ...o.stroke, dash: e.target.value as 'solid' } }))}>
                  <option value="solid">Solid</option>
                  <option value="dashed">Dashed</option>
                  <option value="dotted">Dotted</option>
                </select>
              </label>
              <label className="field">
                <span>Ends</span>
                <select value={first.stroke.cap ?? 'round'} onChange={(e) => commit(ids, (o) => ({ stroke: o.stroke && { ...o.stroke, cap: e.target.value === 'round' ? undefined : e.target.value as 'butt' } }))}>
                  <option value="round">Round</option>
                  <option value="butt">Flat</option>
                  <option value="square">Square</option>
                </select>
              </label>
              <label className="field">
                <span>Corners</span>
                <select value={first.stroke.join ?? 'round'} onChange={(e) => commit(ids, (o) => ({ stroke: o.stroke && { ...o.stroke, join: e.target.value === 'round' ? undefined : e.target.value as 'miter' } }))}>
                  <option value="round">Round</option>
                  <option value="miter">Sharp</option>
                  <option value="bevel">Cut off</option>
                </select>
              </label>
            </div>
          )}
        </section>
      )}

      {hasPaint && !linear && (
        <section>
          <div className="grid-2">
            {all(['rect', 'frame', 'image']) && <NumberField label="Radius" min={0} value={first.radius ?? 0} onChange={(radius) => commit(ids, () => ({ radius }))} />}
            {all(['polygon', 'star']) && <NumberField label={first.type === 'star' ? 'Points' : 'Sides'} min={3} max={64} value={first.sides ?? 3} onChange={(v) => commit(ids, () => ({ sides: Math.round(v) }))} />}
          </div>
          <label className="check">
            <input type="checkbox" checked={!!first.shadow} onChange={(e) => commit(ids, () => ({ shadow: e.target.checked || undefined }))} />
            Drop shadow
          </label>
          {first.shadow && (() => {
            const fall = first.shadowStyle ?? { x: 0, y: 8, blur: 24, color: '#10121e38' };
            const set = (p: Partial<typeof fall>) => commit(ids, () => ({ shadowStyle: { ...fall, ...p } }));
            return (
              <>
                <label className="field"><span>Look</span>
                  <select aria-label="Shadow look" value="" onChange={(e) => commit(ids, () => ({ shadowStyle: SHADOWS[e.target.value] }))}>
                    <option value="" disabled>Choose a style</option>{Object.keys(SHADOWS).map((k) => <option key={k} value={k}>{k}</option>)}
                  </select>
                </label>
                <div className="grid-2">
                  <NumberField label="Across" min={-200} max={200} value={fall.x} onChange={(x) => set({ x })} />
                  <NumberField label="Down" min={-200} max={200} value={fall.y} onChange={(y) => set({ y })} />
                  <NumberField label="Softness" min={0} max={200} value={fall.blur} onChange={(blur) => set({ blur })} />
                </div>
                <ColorRow label="Shadow colour" value={fall.color} allowNone={false} onChange={(color) => color && set({ color })} />
              </>
            );
          })()}
        </section>
      )}
      {hasPaint && !linear && !all(['text']) && !all(['image']) && <ShapeExtras key={ids.join()} sel={sel} />}
    </div>
  );
}

function TextPanel({ sel, label }: { sel: Obj[]; label?: boolean }) {
  const t = sel[0].text!;
  const ids = sel.map((o) => o.id);
  const set = (p: Partial<TextStyle>) => commit(ids, (o) => {
    const text = { ...o.text!, ...p };
    return label ? { text } : { text, height: textHeight(text, o.width) };
  });
  return (
    <section>
      <h3>Text</h3>
      <FontPicker value={t.font} onChange={(font) => set({ font })} />
      <AddFontButton onAdded={(font) => set({ font })} />
      <div className="grid-2">
        <label className="field">
          <span>Weight</span>
          <select value={t.weight} onChange={(e) => set({ weight: Number(e.target.value) })}>
            {[300, 400, 500, 600, 700, 800].map((w) => <option key={w} value={w}>{w}</option>)}
          </select>
        </label>
        <NumberField label="Size" min={1} max={1000} value={t.size} onChange={(size) => set({ size })} />
        <NumberField label="Line" min={0.5} max={5} step={0.1} value={t.lineHeight} onChange={(lineHeight) => set({ lineHeight })} />
        <NumberField label="Tracking" min={-20} max={200} step={0.5} value={t.letterSpacing} onChange={(letterSpacing) => set({ letterSpacing })} />
        <NumberField label="Columns" min={1} max={4} value={t.columns ?? 1} onChange={(columns) => set({ columns })} />
      </div>
      {sel.every((o) => o.type === 'text') && <label className="check"><input type="checkbox" checked={!!t.wrapAround} onChange={(e) => set({ wrapAround: e.target.checked || undefined })} />Wrap words around things on top</label>}
      <div className="btn-row">
        <IconButton icon={AlignLeft} label="Align text left" active={t.align === 'left'} onClick={() => set({ align: 'left' })} />
        <IconButton icon={AlignCenter} label="Align text centre" active={t.align === 'center'} onClick={() => set({ align: 'center' })} />
        <IconButton icon={AlignRight} label="Align text right" active={t.align === 'right'} onClick={() => set({ align: 'right' })} />
        <IconButton icon={AlignJustify} label="Justify text" active={t.align === 'justify'} onClick={() => set({ align: 'justify' })} />
        <IconButton icon={Italic} label="Italic" active={t.italic} onClick={() => set({ italic: !t.italic })} />
        <IconButton icon={Underline} label="Underline" active={t.underline} onClick={() => set({ underline: !t.underline })} />
      </div>
      <label className="field">
        <span>List</span>
        <select value={t.list} onChange={(e) => set({ list: e.target.value as TextStyle['list'] })}>
          <option value="none">None</option>
          <option value="bullet">Bulleted</option>
          <option value="number">Numbered</option>
        </select>
      </label>
      {sel.every((o) => o.type === 'text') && (
        <>
          <label className="field"><span>Up and down</span>
            <select aria-label="Vertical alignment" value={t.valign ?? ''} onChange={(e) => commit(ids, (o) => ({ text: { ...o.text!, valign: (e.target.value || undefined) as 'middle' } }))}>
              <option value="">Top</option><option value="middle">Middle</option><option value="bottom">Bottom</option>
            </select>
          </label>
          <label className="field"><span>Curve</span>
            <select aria-label="Curved text" value="" onChange={(e) => {
              const curve = curvePreset(e.target.value as CurveName);
              commit(ids, (o) => ({ curve, height: curve ? Math.max(o.height, o.width * 0.4) : textHeight(o.text!, o.width) }));
            }}>
              <option value="" disabled>Choose a shape</option><option value="straight">Straight</option><option value="arch">Arch</option><option value="smile">Smile</option><option value="wave">Wave</option><option value="circle">Circle</option>
            </select>
          </label>
          <ColorRow label="Outline" value={t.outline?.color ?? null} onChange={(c) => set({ outline: c ? { width: t.outline?.width ?? 2, color: c } : undefined })} />
          {t.outline && <NumberField label="Outline width" min={0} max={50} value={t.outline.width} onChange={(width) => set({ outline: { ...t.outline!, width } })} />}
          <ColorRow label="Glow" value={t.glow ?? null} onChange={(c) => set({ glow: c ?? undefined })} />
        </>
      )}
      {label && <ColorRow label="Text colour" value={t.color ?? '#1c1d21'} allowNone={false} onChange={(c) => c && set({ color: c })} />}
    </section>
  );
}

function ConnectorPanel({ o, ids }: { o: Obj; ids: string[] }) {
  const set = (p: Partial<Conn>) => commit(ids, (x) => ({ conn: { ...x.conn!, ...p } }));
  const head = (label: string, key: 'startHead' | 'endHead') => (
    <label className="field">
      <span>{label}</span>
      <select value={o.conn![key]} onChange={(e) => set({ [key]: e.target.value as Head })}>
        {HEADS.map(([v, name]) => <option key={v} value={v}>{name}</option>)}
      </select>
    </label>
  );
  return (
    <section>
      <h3>Connector</h3>
      <label className="field">
        <span>Route</span>
        <select value={o.conn!.route} onChange={(e) => set({ route: e.target.value as Conn['route'] })}>
          <option value="straight">Straight</option>
          <option value="elbow">Right angle</option>
          <option value="curved">Curved</option>
        </select>
      </label>
      {head('Start', 'startHead')}
      {head('End', 'endHead')}
      <p className="hint">Drag an end onto a shape to attach it, or the middle handle to bend the line. Double-click the line to label it.</p>
    </section>
  );
}

function ImagePanel({ o, ids }: { o: Obj; ids: string[] }) {
  const asset = useEditor((s) => (o.assetId ? s.doc.assets[o.assetId] : undefined));
  const [tolerance, setTolerance] = useState(12);
  const [busy, setBusy] = useState(false);
  const [retouch, setRetouch] = useState(false);
  const [sizing, setSizing] = useState(false);
  const [warping, setWarping] = useState(false);
  const [tuning, setTuning] = useState(false);
  const [flat, setFlat] = useState<Blob>();
  const closeTuning = useCallback(() => setTuning(false), []);
  return (
    <section>
      <h3>Image</h3>
      <button type="button" className="btn" onClick={() => setRetouch(true)}>Retouch and select</button>
      <button type="button" className="btn" onClick={() => setSizing(true)}>Turn, straighten and resize</button>
      {sizing && <SizeDialog id={o.id} onClose={() => setSizing(false)} />}
      <button type="button" className="btn" onClick={() => setWarping(true)}>Warp and perspective</button>
      {warping && <WarpDialog id={o.id} onClose={() => setWarping(false)} />}
      <button type="button" className="btn" onClick={() => setTuning(true)}>Light, colour and detail</button>
      <button type="button" className="btn" onClick={() => void db.assets.get(o.assetId!).then((row) => (row ? setFlat(row.blob) : fail(new Error('The picture file is missing.'))))}>Straighten perspective</button>
      {flat && <ScanDialog source={flat} onClose={() => setFlat(undefined)} onDone={(picture) => replacePicture(o.id, picture)} />}
      {tuning && <DevelopDialog id={o.id} onClose={closeTuning} />}
      {retouch && <Retouch id={o.id} onClose={() => setRetouch(false)} />}
      {asset?.mime === 'image/svg+xml' && (
        <button type="button" className="btn" onClick={async () => {
          try {
            const row = await db.assets.get(o.assetId!);
            if (row) insertSvgShapes(await row.blob.text(), { x: o.x, y: o.y }, o);
          } catch (e) { fail(e); }
        }}>Convert to editable shapes</button>
      )}
      <PicturePick id={o.id} label="Replace picture" />
      <PictureColours id={o.assetId!} />
      <div className="btn-row">
        <IconButton icon={FlipHorizontal2} label="Flip horizontally" active={o.flipX} onClick={() => commit(ids, (x) => ({ flipX: !x.flipX }))} />
        <IconButton icon={FlipVertical2} label="Flip vertically" active={o.flipY} onClick={() => commit(ids, (x) => ({ flipY: !x.flipY }))} />
      </div>
      <label className="field">
        <span>Filter</span>
        <select aria-label="Filter" value={FILTERS.find(([, a]) => JSON.stringify(a) === JSON.stringify(o.adjust))?.[0] ?? 'Custom'}
          onChange={(e) => commit(ids, () => ({ adjust: FILTERS.find(([name]) => name === e.target.value)?.[1] }))}>
          {FILTERS.map(([name]) => <option key={name}>{name}</option>)}
          {!FILTERS.some(([, a]) => JSON.stringify(a) === JSON.stringify(o.adjust)) && <option>Custom</option>}
        </select>
      </label>
      {ADJUSTMENTS.map(([key, name, neutral, min, max]) => (
        <label className="slider" key={`${o.id}-${key}-${o.adjust?.[key] ?? neutral}`}>
          <span>{name} {o.adjust?.[key] ?? neutral}</span>
          {/* committed on release, so one drag is one undo step */}
          <input type="range" min={min} max={max} defaultValue={o.adjust?.[key] ?? neutral}
            onPointerUp={(e) => { const v = Number(e.currentTarget.value); commit(ids, (x) => ({ adjust: { ...x.adjust, [key]: v } })); }}
            onKeyUp={(e) => { const v = Number(e.currentTarget.value); if (v !== (o.adjust?.[key] ?? neutral)) commit(ids, (x) => ({ adjust: { ...x.adjust, [key]: v } })); }} />
        </label>
      ))}
      <h3>Crop</h3>
      <label className="field"><span>Shape</span>
        <select aria-label="Crop shape" value="" onChange={(e) => {
          const meta = useEditor.getState().doc.assets[o.assetId!];
          if (!meta?.width || !meta.height) return;
          const ratio = e.target.value === 'original' ? meta.width / meta.height : Number(e.target.value);
          commit(ids, (x) => setCrop(x, ratioCrop(meta.width!, meta.height!, ratio)));
        }}>
          <option value="" disabled>Choose</option><option value="original">As taken</option><option value="1">Square</option>
          <option value={4 / 3}>4 : 3</option><option value={3 / 4}>3 : 4</option><option value={16 / 9}>16 : 9</option><option value={9 / 16}>9 : 16</option>
        </select>
      </label>
      <div className="grid-2">
        {([['Left', 'x'], ['Top', 'y'], ['Right', 'w'], ['Bottom', 'h']] as const).map(([name, side]) => {
          const c = o.crop ?? { x: 0, y: 0, w: 1, h: 1 };
          const trim = { x: c.x, y: c.y, w: 1 - c.x - c.w, h: 1 - c.y - c.h }[side];
          return <NumberField key={side} label={name} suffix="%" min={0} max={95} value={Math.round(trim * 100)} onChange={(v) => {
            const t = v / 100;
            const next = side === 'x' ? { ...c, x: t, w: c.x + c.w - t } : side === 'y' ? { ...c, y: t, h: c.y + c.h - t }
              : side === 'w' ? { ...c, w: 1 - c.x - t } : { ...c, h: 1 - c.y - t };
            commit(ids, (x) => setCrop(x, next));
          }} />;
        })}
      </div>
      {o.crop && <button type="button" className="btn" onClick={() => commit(ids, (x) => setCrop(x, { x: 0, y: 0, w: 1, h: 1 }))}>Reset crop</button>}
      <h3>Background</h3>
      <label className="slider">
        <span>Tolerance {tolerance}</span>
        <input type="range" min={2} max={60} value={tolerance} onChange={(e) => setTolerance(Number(e.target.value))} />
      </label>
      <button type="button" className="btn" disabled={busy} onClick={() => {
        setBusy(true);
        cutOutBackground(o.id, tolerance).then((ok) => { if (!ok) toast('No plain background found at the edges.'); }, fail).finally(() => setBusy(false));
      }}>{busy ? 'Working…' : 'Remove plain background'}</button>
      <p className="hint">Works when the background is one even colour.</p>
      {asset && (
        <p className="hint">
          Original {Math.round(asset.width)} × {Math.round(asset.height)}
          {asset.credit && <><br />By {asset.credit}{asset.source ? `, via ${asset.source}` : ''}</>}
        </p>
      )}
    </section>
  );
}

function PenPanel() {
  const scribble = useEditor((s) => s.prefs.scribbleErase);
  const pen = useEditor((s) => s.pen);
  const tool = useEditor((s) => s.tool);
  const set = useEditor((s) => s.setPen);
  return (
    <div className="panel-scroll">
      <section>
        <h3>{tool === 'pencil' ? 'Pencil' : 'Highlighter'}</h3>
        {tool === 'pencil' && (
          <>
            <label className="field">
              <span>Brush</span>
              <select value={pen.brush} onChange={(e) => set({ brush: e.target.value as typeof pen.brush })}>
                {BRUSHES.map(([v, name]) => <option key={v} value={v}>{name}</option>)}
              </select>
            </label>
            <label className="field">
              <span>Mirror</span>
              <select aria-label="Symmetry" value={pen.symmetry ?? 'off'} onChange={(e) => set({ symmetry: e.target.value as Symmetry, axis: viewCenter() })}>
                {SYMMETRIES.map(([v, label]) => <option key={v} value={v}>{label}</option>)}
              </select>
            </label>
            <label className="check"><input type="checkbox" checked={!!pen.nib} onChange={(e) => set({ nib: e.target.checked ? { spacing: 0.3, roundness: 0.35, angle: -40, scatter: 0 } : undefined })} />Shaped tip</label>
            {pen.nib && ([['spacing', 'Spacing', 0.1, 3, 0.05], ['roundness', 'Roundness', 0.05, 1, 0.05], ['angle', 'Tip angle', -90, 90, 5], ['scatter', 'Scatter', 0, 2, 0.1]] as const).map(([key, name, min, max, step]) => (
              <label className="slider" key={key}>
                <span>{name} {pen.nib![key]}</span>
                <input type="range" aria-label={name} min={min} max={max} step={step} value={pen.nib![key]} onChange={(e) => set({ nib: { ...pen.nib!, [key]: Number(e.target.value) } })} />
              </label>
            ))}
            <label className="field">
              <span>My pens</span>
              <select aria-label="Saved pens" value="" onChange={(e) => {
                const saved = pen.saved ?? [];
                if (e.target.value === '+') set({ saved: [...saved, { name: `${pen.brush} ${pen.width}px ${saved.length + 1}`, brush: pen.brush, color: pen.color, width: pen.width, opacity: pen.opacity ?? 1, smoothing: pen.smoothing, nib: pen.nib }].slice(-12) });
                else if (e.target.value === '-') set({ saved: [] });
                else if (e.target.value) { const { name: _, ...look } = saved[Number(e.target.value)]; set(look); }
              }}>
                <option value="">Choose or save</option>
                {(pen.saved ?? []).map((b, i) => <option key={b.name} value={i}>{b.name}</option>)}
                <option value="+">Save this brush</option>
                {!!pen.saved?.length && <option value="-">Forget saved brushes</option>}
              </select>
            </label>
            <label className="field">
              <span>Shapes</span>
              <select aria-label="Shape assist" value={pen.assist} onChange={(e) => set({ assist: e.target.value as typeof pen.assist })}>
                <option value="off">Leave as drawn</option>
                <option value="suggest">Suggest a shape</option>
                <option value="auto">Correct automatically</option>
              </select>
            </label>
          </>
        )}
        {tool === 'pencil'
          ? <ColorRow label="Ink" value={pen.color} allowNone={false} onChange={(c) => c && set({ color: c })} />
          : <ColorRow label="Highlight" value={pen.markColor ?? '#ffd84d'} allowNone={false} onChange={(c) => c && set({ markColor: c, markInk: undefined })} />}
        <label className="slider">
          <span>Width {pen.width}</span>
          <input type="range" min={1} max={32} value={pen.width} onChange={(e) => set({ width: Number(e.target.value) })} />
        </label>
        {tool === 'pencil' && (
          <label className="check">
            <input type="checkbox" checked={!!scribble} onChange={(e) => useEditor.getState().setPrefs({ scribbleErase: e.target.checked })} />
            Scribble over a drawing to delete it
          </label>
        )}
        <label className="slider">
          <span>Stabiliser {Math.round(pen.smoothing * 100)}%</span>
          <input type="range" min={0} max={1} step={0.05} value={pen.smoothing} onChange={(e) => set({ smoothing: Number(e.target.value) })} />
        </label>
      </section>
    </div>
  );
}

function ComponentPanel({ sel }: { sel: Obj[] }) {
  const first = sel[0];
  if (sel.length === 1 && first.instanceOf)
    return (
      <section>
        <h3>Linked copy</h3>
        <p className="hint">Follows its main component. Changes to colour or wording made here are kept.</p>
        <VariantPanel o={first} />
        <button type="button" className="btn" onClick={() => detachInstance(first.id)}>Detach</button>
      </section>
    );
  if (sel.length === 1 && first.component) return <section><h3>Main component</h3><p className="hint">Edits here update every linked copy. Add copies from the Diagram shapes panel.</p><VariantPanel o={first} /></section>;
  if (sel.some((o) => o.sourceId || o.type === 'connector')) return null;
  return <section><button type="button" className="btn" onClick={() => { if (!makeComponent()) toast('Those objects cannot become a component.'); }}>Create component</button></section>;
}

function PatternPanel({ o, ids }: { o: Obj; ids: string[] }) {
  const p = o.pattern;
  const set = (pattern: Obj['pattern']) => commit(ids, () => ({ pattern }));
  return (
    <section>
      <h3>Pattern and texture</h3>
      <label className="field">
        <span>Marks</span>
        <select aria-label="Pattern" value={p?.kind ?? ''} onChange={(e) => set(e.target.value ? { color: '#1c1d21', scale: 1, ...p, kind: e.target.value as PatternKind } : undefined)}>
          <option value="">None</option>
          {Object.entries(PATTERNS).map(([k, t]) => <option key={k} value={k}>{t.label}</option>)}
        </select>
      </label>
      {p && (
        <>
          <ColorRow label="Mark colour" value={p.color} allowNone={false} onChange={(color) => color && set({ ...p, color })} />
          <NumberField label="Size %" value={Math.round(p.scale * 100)} onChange={(v) => set({ ...p, scale: Math.min(8, Math.max(0.25, v / 100)) })} />
        </>
      )}
    </section>
  );
}

function CssPanel({ o }: { o: Obj }) {
  const [open, setOpen] = useState(false);
  return (
    <section>
      <h3>For developers</h3>
      <button type="button" className="btn" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Hide CSS' : 'Show CSS'}</button>
      {open && (
        <>
          <pre className="css-box">{cssFor(o)}</pre>
          <button type="button" className="btn" onClick={() => navigator.clipboard.writeText(cssFor(o)).then(() => toast('CSS copied.'), () => toast('Select the text and copy it.'))}>Copy CSS</button>
        </>
      )}
    </section>
  );
}

function GradientPanel({ o, ids }: { o: Obj; ids: string[] }) {
  const g = o.gradient;
  const set = (gradient: Gradient | undefined) => commit(ids, () => ({ gradient }));
  const stop = (i: number, change: Partial<Gradient['stops'][number]>) =>
    set({ ...g!, stops: g!.stops.map((s, k) => (k === i ? { ...s, ...change } : s)) });
  return (
    <section>
      <h3>Gradient</h3>
      <label className="field">
        <span>Fill</span>
        <select aria-label="Gradient type" value={g?.type ?? 'none'} onChange={(e) => {
          const type = e.target.value as Gradient['type'] | 'none';
          set(type === 'none' ? undefined : { ...(g ?? defaultGradient(o.fill ?? '#ffffff')), type });
        }}>
          <option value="none">Solid</option>
          <option value="linear">Linear gradient</option>
          <option value="radial">Radial gradient</option>
          <option value="conic">Angular gradient</option>
        </select>
      </label>
      {g && (
        <>
          {g.type !== 'radial' && <NumberField label="Angle °" value={g.angle} onChange={(angle) => set({ ...g, angle })} />}
          {g.stops.map((s, i) => (
            <div key={i}>
              <ColorRow label={`Stop ${i + 1}`} value={s.color} allowNone={false} onChange={(color) => color && stop(i, { color })} />
              <NumberField label="At %" value={Math.round(s.at * 100)} onChange={(v) => stop(i, { at: Math.min(100, Math.max(0, v)) / 100 })} />
            </div>
          ))}
          <div className="row">
            <button type="button" className="btn" disabled={g.stops.length >= 8}
              onClick={() => set({ ...g, stops: [...g.stops, { at: 0.5, color: '#ffffff' }].sort((a, b) => a.at - b.at) })}>Add stop</button>
            <button type="button" className="btn" disabled={g.stops.length <= 2} onClick={() => set({ ...g, stops: g.stops.slice(0, -1) })}>Remove stop</button>
          </div>
        </>
      )}
    </section>
  );
}

function LayoutSection() {
  const run = (dir: 'down' | 'right' | 'tree' | 'radial') => { if (!autoLayout(dir)) toast('Connect or select at least two shapes first.'); };
  return (
    <section>
      <h3>Auto layout</h3>
      <div className="row">
        <button type="button" className="btn" onClick={() => run('down')}>Top to bottom</button>
        <button type="button" className="btn" onClick={() => run('right')}>Left to right</button>
        <button type="button" className="btn" onClick={() => run('tree')}>Tree</button>
        <button type="button" className="btn" onClick={() => run('radial')}>Radial</button>
      </div>
    </section>
  );
}

function PagePanel() {
  const page = useEditor((s) => s.page());
  const prefs = useEditor((s) => s.prefs);
  const set = useEditor((s) => s.setPrefs);
  const count = Object.keys(page.objects).length;
  return (
    <div className="panel-scroll">
      <section>
        <h3>{page.name}</h3>
        <ColorRow label="Background" value={page.background ?? PAPER} allowNone={false}
          onChange={(c) => useEditor.getState().commit((p) => ({ ...p, background: c }))} />
        <label className="field">
          <span>Paper</span>
          <select aria-label="Paper style" value={page.paper ?? ''} onChange={(e) => useEditor.getState().commit((p) => ({ ...p, paper: (e.target.value || undefined) as PaperKind | undefined }))}>
            <option value="">Plain</option>
            {Object.entries(PAPER_STYLES).map(([k, s]) => <option key={k} value={k}>{s.label}</option>)}
          </select>
        </label>
        <p className="hint">{count} {count === 1 ? 'object' : 'objects'}</p>
      </section>
      {Object.values(page.objects).some((o) => o.conn) && <LayoutSection />}
      <StylesPanel sel={[]} />
      <section>
        <h3>Canvas</h3>
        <label className="field">
          <span>Grid style</span>
          <select aria-label="Grid style" value={prefs.gridStyle ?? 'auto'} onChange={(e) => set({ gridStyle: e.target.value === 'auto' ? undefined : (e.target.value as 'lines' | 'dots') })}>
            <option value="auto">Automatic</option>
            <option value="lines">Graph lines</option>
            <option value="dots">Dots</option>
          </select>
        </label>
        <label className="field">
          <span>Dark page</span>
          <select aria-label="Dark page colour" value={prefs.darkShade ?? 'charcoal'} onChange={(e) => set({ darkShade: e.target.value as 'charcoal' | 'black' })}>
            <option value="charcoal">Charcoal grey</option>
            <option value="black">Pure black</option>
          </select>
        </label>
        {([['grid', 'Grid'], ['snap', 'Snap and smart guides'], ['rulers', 'Rulers'], ['minimap', 'Minimap']] as const).map(([k, label]) => (
          <label className="check" key={k}>
            <input type="checkbox" checked={prefs[k]} onChange={(e) => set({ [k]: e.target.checked })} />
            {label}
          </label>
        ))}
      </section>
    </div>
  );
}

function EffectsPanel({ o, ids }: { o: Obj; ids: string[] }) {
  return (
    <section>
      <h3>Effects</h3>
      <div className="grid-2">
        <NumberField label="Blur" min={0} max={100} value={o.blur ?? 0} onChange={(v) => commit(ids, () => ({ blur: v || undefined }))} />
      </div>
      <label className="field">
        <span>Blend</span>
        <select value={o.blend ?? ''} onChange={(e) => commit(ids, () => ({ blend: (e.target.value || undefined) as Obj['blend'] }))}>
          <option value="">Normal</option>
          {BLENDS.map((b) => <option key={b} value={b}>{b.replace('-', ' ')}</option>)}
        </select>
      </label>
      {ids.length > 1 && (
        <button type="button" className="btn" onClick={() => { if (!maskSelection()) toast('Select at least two objects on the same level.'); }}>Mask with bottom shape</button>
      )}
      {o.mask && <button type="button" className="btn" onClick={() => commit(ids, () => ({ mask: undefined }))}>Release mask</button>}
    </section>
  );
}

function EraserPanel() {
  const part = useEditor((s) => !!s.prefs.erasePart);
  const set = useEditor((s) => s.setPrefs);
  return (
    <div className="panel-scroll">
      <section>
        <h3>Eraser</h3>
        <label className="field">
          <span>Erases</span>
          <select aria-label="Eraser mode" value={part ? 'part' : 'object'} onChange={(e) => set({ erasePart: e.target.value === 'part' })}>
            <option value="object">Whole objects</option>
            <option value="part">Parts of strokes</option>
          </select>
        </label>
      </section>
    </div>
  );
}

function TablePanel({ o }: { o: Obj }) {
  const { cells, header } = o.table!;
  const size = (rows: number, cols: number) => commit([o.id], (x) => { const t = resizeTable(x, rows, cols); return { table: t.table, width: t.width, height: t.height }; });
  return (
    <section>
      <h3>Table</h3>
      <div className="grid-2">
        <NumberField label="Rows" min={1} max={200} value={cells.length} onChange={(v) => size(v, cells[0].length)} />
        <NumberField label="Columns" min={1} max={30} value={cells[0].length} onChange={(v) => size(cells.length, v)} />
      </div>
      <label className="check"><input type="checkbox" checked={header} onChange={(e) => commit([o.id], (x) => ({ table: { ...x.table!, header: e.target.checked } }))} />First row is a heading</label>
      <textarea className="source" rows={3} aria-label="Paste table data" placeholder="Paste cells from a spreadsheet or CSV to replace the table" value=""
        onChange={(e) => {
          if (!e.target.value.trim()) return;
          const next = tableObject(0, 0, parseRows(e.target.value));
          commit([o.id], (x) => ({ table: { ...next.table!, header: x.table!.header }, width: (x.width / x.table!.cells[0].length) * next.table!.cells[0].length, height: (x.height / x.table!.cells.length) * next.table!.cells.length }));
        }} />
      <p className="hint">Double-click a cell to type in it.</p>
    </section>
  );
}

function MotionPanel({ o, ids = [o.id], field, label, choices }: { o: Obj; ids?: string[]; field: 'transition' | 'anim'; label: string; choices: readonly string[] }) {
  return (
    <section>
      <label className="field">
        <span>{label}</span>
        <select aria-label={label} value={o[field] ?? ''} onChange={(e) => commit(ids, () => ({ [field]: e.target.value || undefined }))}>
          <option value="">None</option>
          {choices.map((c) => <option key={c} value={c}>{c[0].toUpperCase() + c.slice(1)}</option>)}
        </select>
      </label>
    </section>
  );
}

function PicturePick({ id, label }: { id: string; label: string }) {
  return (
    <label className="btn file-btn">
      {label}
      <input type="file" className="sr-only" aria-label={label} accept="image/png,image/jpeg,image/webp,image/avif,image/gif,image/svg+xml"
        onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void fillWithPicture(id, f).catch(fail); }} />
    </label>
  );
}
