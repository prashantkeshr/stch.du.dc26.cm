import { create } from 'zustand';
import type { Symmetry } from '../model/symmetry';
import { createDoc, createPage } from '../model/factory';
import { topLevel, withDescendants } from '../model/tree';
import type { Brush } from '../model/stroke';
import type { Doc, Obj, Page } from '../model/types';
import { reroute } from '../model/connect';
import { recognize, shapeFrom, SHAPE_NAMES } from '../model/recognize';
import { pathPoints } from '../model/geometry';
import { layered, radial, tree } from '../model/layout';
import { applyAutoLayout } from '../model/autolayout';
import { tableObject } from '../model/table';
import { attachmentObject } from '../model/links';
import { storeAsset } from '../storage/assets';
import { pageObjects, readPdf } from '../storage/pdfImport';
import { parseSvg, svgShapes } from '../export/svgImport';
import { selectionBounds } from '../model/tree';
import { applyPins } from '../model/pins';
import { textOnPath } from '../model/textpath';
import { addMindNode, isMind, layoutMind, mindRoot } from '../model/mind';
import type { LibraryItem } from '../model/library';
import { libraryObject } from '../model/library';
import { booleanOp, type BooleanOp } from '../model/boolean';
import { createComponent, detach, instantiate, syncComponents, syncDoc } from '../model/components';
import { toPath } from '../model/path';
import { quickAdd, type Direction } from '../model/quickAdd';
import { pasteStyle, styleOf, type Style } from '../model/style';
import * as cmd from './commands';
import { toast } from '../ui/controls';

export type Tool =
  | 'select' | 'lasso' | 'pan' | 'frame' | 'rect' | 'ellipse' | 'polygon' | 'star' | 'line' | 'arrow'
  | 'text' | 'pen' | 'sticky' | 'connector' | 'pencil' | 'highlighter' | 'eraser' | 'bucket' | 'laser' | 'cutter' | 'paint';

export interface View { x: number; y: number; zoom: number }
export interface Prefs { grid: boolean; snap: boolean; rulers: boolean; minimap: boolean; erasePart?: boolean; eraserSize?: number; cutShape?: 'free' | 'rect' | 'ellipse'; cutMode?: 'erase' | 'lift' | 'keep'; /** strokes stay inside the shape they start on */ lockShape?: boolean; /** strokes running off a frame come back on the other side */ seamless?: boolean; /** vanishing points of the perspective guides */ vps?: { x: number; y: number }[]; /** strokes run along isometric directions */ iso?: boolean; /** the person has turned rulers on or off themselves */ rulersSet?: boolean; /** the page before shows faintly, for drawing frames */ onion?: boolean; gridStyle?: 'lines' | 'dots'; darkShade?: 'charcoal' | 'black'; /** private idea gathering: sticky notes show no words */ hideNotes?: boolean; /** a zigzag over drawings deletes them */ scribbleErase?: boolean; /** degrees the view is turned */ turn?: number; /** the view shows mirrored, to check a drawing */ flip?: boolean; fisheye?: boolean; /** what the paint brush does */ paintMode?: 'brush' | 'erase' | 'smudge' | 'blend' | 'hide' | 'reveal'; paintBrush?: string; paintMedia?: import('../model/brushEngine').Media; paintEngine?: Partial<import('../model/brushEngine').Engine>; paintPresets?: { name: string; media: import('../model/brushEngine').Media; brush: string; size: number; hardness: number; engine: Partial<import('../model/brushEngine').Engine> }[]; /** paint only where there already is paint */ paintLock?: boolean; /** pen pressure changes strength too */ paintPressure?: boolean; paintSize?: number; paintStrength?: number; paintHardness?: number; /** the next stroke starts its own layer */ paintNew?: boolean; /** shapes as thin lines only */ outline?: boolean; /** as it will look at one pixel per unit */ pixels?: boolean }
export interface Pen { color: string; width: number; smoothing: number; opacity?: number; brush: Brush; assist: 'off' | 'suggest' | 'auto'; /** rainbow or gradient colours; picking a plain colour clears them */ ink?: string[]; inkSpread?: number;
  nib?: import('../model/nib').Nib;
  /** the highlighter keeps colours of its own */ markColor?: string; markInk?: string[];
  symmetry?: Symmetry; /** where the mirror lines cross */ axis?: { x: number; y: number };
  saved?: { name: string; brush: Brush; color: string; width: number; opacity: number; smoothing: number }[] }
/** A recognised shape waiting for the user to accept it. */
export interface Suggestion { id: string; obj: Obj; name: string }

const HISTORY = 200;
/** One undo step: the document and what was selected at that moment. */
interface Step { doc: Doc; selection: string[] }
const load = <T,>(key: string, d: T): T => {
  try { return { ...d, ...JSON.parse(localStorage.getItem(key) ?? '{}') }; } catch { return d; }
};

/** Rulers crowd a touch screen, so there they stay off until asked for. */
const startingPrefs = (): Prefs => {
  const prefs = load<Prefs>('dsketch:prefs', { grid: true, snap: true, rulers: true, minimap: true });
  const touch = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
  return touch && !prefs.rulersSet ? { ...prefs, rulers: false } : prefs;
};

interface State {
  doc: Doc;
  past: Step[];
  future: Step[];
  /** document as it was when the current gesture began */
  base: Doc | null;
  baseSelection: string[];
  selection: string[];
  entered: string | null;
  tool: Tool;
  view: View;
  size: { width: number; height: number };
  prefs: Prefs;
  pen: Pen;
  /** draft of the text object open in the on-canvas editor */
  editing: Obj | null;
  /** the handwriting pad is open for the text being edited */
  handwriting?: boolean;
  /** comment pin that is open */
  comment: string | null;
  voting: boolean;
  /** table cell open for typing */
  cell: { id: string; row: number; col: number } | null;
  suggestion: Suggestion | null;
  /** vector object whose nodes are being edited */
  nodes: { id: string; sel: [number, number] | null } | null;
  open(doc: Doc): void;
  page(): Page;
  commit(fn: (page: Page) => Page): void;
  commitDoc(fn: (doc: Doc) => Doc): void;
  begin(): void;
  /** Applies fn to the page as it was at begin(), so drags never accumulate error. */
  preview(fn: (page: Page) => Page): void;
  end(): void;
  cancel(): void;
  undo(): void;
  redo(): void;
  select(ids: string[]): void;
  /** the tool panel is folded into a round icon while drawing; choosing a tool opens it again */
  panelFolded: boolean;
  setTool(tool: Tool): void;
  setView(view: Partial<View>): void;
  setPrefs(p: Partial<Prefs>): void;
  setPen(p: Partial<Pen>): void;
}

const onPage = (doc: Doc, fn: (p: Page) => Page): Doc => {
  let changed = false;
  const pages = doc.pages.map((p) => {
    if (p.id !== doc.activePageId) return p;
    let n = fn(p);
    changed = n !== p;
    // Linked copies follow their main component; connectors then settle on the result.
    if (changed) n = reroute(syncComponents(applyAutoLayout(reroute(applyPins(p, n)))));
    return n;
  });
  return changed ? syncDoc({ ...doc, pages, updatedAt: Date.now() }) : doc;
};

const activePage = (doc: Doc) => doc.pages.find((p) => p.id === doc.activePageId) ?? doc.pages[0];
const keep = (doc: Doc, ids: string[]) => ids.filter((i) => activePage(doc).objects[i]);
const push = (past: Step[], doc: Doc, selection: string[]) => [...past.slice(-(HISTORY - 1)), { doc, selection }];

export const useEditor = create<State>((set, get) => ({
  doc: createDoc(),
  past: [],
  future: [],
  base: null,
  baseSelection: [],
  selection: [],
  entered: null,
  tool: 'select',
  panelFolded: false,
  view: { x: 0, y: 0, zoom: 1 },
  size: { width: 1, height: 1 },
  prefs: startingPrefs(),
  pen: load<Pen>('dsketch:pen', { color: '#1c1d21', width: 3, smoothing: 0.5, brush: 'pen', assist: 'suggest' }),
  editing: null,
  cell: null,
  comment: null,
  voting: false,
  suggestion: null,
  nodes: null,

  open: (doc) => set({ comment: null, voting: false, cell: null, doc, past: [], future: [], base: null, selection: [], entered: null, editing: null, suggestion: null, nodes: null, tool: 'select' }),
  page: () => activePage(get().doc),

  commit: (fn) => get().commitDoc((d) => onPage(d, fn)),
  commitDoc: (fn) => {
    const { doc, past, selection } = get();
    const next = fn(doc);
    if (next === doc) return;
    set({ doc: next, past: push(past, doc, selection), future: [], selection: keep(next, selection), suggestion: null });
  },

  begin: () => set({ base: get().doc, baseSelection: get().selection, suggestion: null }),
  preview: (fn) => {
    const { base } = get();
    if (base) set({ doc: onPage(base, fn) });
  },
  end: () => {
    const { base, baseSelection, doc, past } = get();
    if (!base) return;
    set(base === doc ? { base: null } : { base: null, past: push(past, base, baseSelection), future: [] });
  },
  cancel: () => {
    const { base } = get();
    if (base) set({ doc: base, base: null });
  },

  undo: () => {
    get().end();
    const { past, doc, future, selection } = get();
    const step = past[past.length - 1];
    if (step) set({ doc: step.doc, past: past.slice(0, -1), future: [{ doc, selection }, ...future], selection: keep(step.doc, step.selection), editing: null, suggestion: null, nodes: null });
  },
  redo: () => {
    const { past, doc, future, selection } = get();
    const [step, ...rest] = future;
    if (step) set({ doc: step.doc, past: push(past, doc, selection), future: rest, selection: keep(step.doc, step.selection), editing: null, suggestion: null, nodes: null });
  },

  select: (selection) => set({ selection, nodes: null }),
  setTool: (tool) => set({ panelFolded: false, tool, nodes: null, ...(tool === 'select' || tool === 'lasso' || tool === 'cutter' || tool === 'paint' ? {} : { selection: [], entered: null }) }),
  setView: (v) => {
    const view = { ...get().view, ...v };
    view.zoom = Math.min(32, Math.max(0.02, view.zoom));
    set({ view });
  },
  setPrefs: (p) => {
    const prefs = { ...get().prefs, ...p, ...('rulers' in p ? { rulersSet: true } : {}) };
    localStorage.setItem('dsketch:prefs', JSON.stringify(prefs));
    set({ prefs });
  },
  setPen: (p) => {
    const pen = { ...get().pen, ...p };
    if ('color' in p && !('ink' in p)) delete pen.ink;
    localStorage.setItem('dsketch:pen', JSON.stringify(pen));
    set({ pen });
  },
}));

// --- actions shared by menus, toolbar and keyboard ---
const s = () => useEditor.getState();

export interface Clip { dsketch: 1; objects: Obj[]; roots: string[] }

export function copySelection(): Clip | null {
  const page = s().page();
  const roots = topLevel(page, s().selection);
  return roots.length ? { dsketch: 1, objects: withDescendants(page, roots), roots } : null;
}

export function pasteClip(clip: Clip, dx = 16, dy = 16) {
  const c = cmd.cloneObjects(clip.objects, clip.roots, dx, dy);
  s().commit((p) => cmd.insert(p, c.objects, c.roots));
  s().select(c.roots);
}

export function deleteSelection() {
  const ids = s().selection.filter((i) => !s().page().objects[i]?.locked);
  if (!ids.length) return;
  s().commit((p) => cmd.remove(p, ids));
  const after = s().doc;
  // Only offered while nothing else has happened, so it can only undo this.
  toast(`Deleted ${ids.length === 1 ? '1 object' : `${ids.length} objects`}.`, { label: 'Undo', run: () => { if (s().doc === after) s().undo(); } });
}

export function duplicateSelection() {
  const r = cmd.duplicate(s().page(), s().selection);
  s().commit(() => r.page);
  s().select(r.ids);
}

export function groupSelection() {
  const r = cmd.group(s().page(), s().selection);
  if (!r.id) return;
  s().commit(() => r.page);
  s().select([r.id]);
}

export function ungroupSelection() {
  const r = cmd.ungroup(s().page(), s().selection);
  s().commit(() => r.page);
  useEditor.setState({ entered: null });
  s().select(r.ids);
}

export const orderSelection = (how: cmd.Order) => s().commit((p) => cmd.reorder(p, s().selection, how));

export function toggleFlag(flag: 'locked' | 'visible') {
  const sel = s().selection;
  const page = s().page();
  if (!sel.length) return;
  const value = !page.objects[sel[0]][flag];
  s().commit((p) => cmd.patch(p, sel, () => ({ [flag]: value })));
}

export function addPage() {
  const page = createPage(`Page ${s().doc.pages.length + 1}`);
  s().commitDoc((d) => ({ ...d, pages: [...d.pages, page], activePageId: page.id }));
  s().select([]);
}

export function switchPage(id: string) {
  // Page switching is navigation, not an edit, so it is not an undo step.
  useEditor.setState({ doc: { ...s().doc, activePageId: id }, selection: [], entered: null, editing: null });
}

export function deletePage(id: string) {
  s().commitDoc((d) => {
    if (d.pages.length < 2) return d;
    const i = d.pages.findIndex((p) => p.id === id);
    const pages = d.pages.filter((p) => p.id !== id);
    return { ...d, pages, activePageId: d.activePageId === id ? pages[Math.max(0, i - 1)].id : d.activePageId };
  });
  s().select([]);
}

/** The shape a freehand stroke looks like, ready to replace it. */
export function recognizeStroke(id: string): Suggestion | null {
  const o = s().page().objects[id];
  if (!o || o.type !== 'path' || o.highlight) return null;
  const found = recognize(pathPoints(o));
  return found ? { id, obj: shapeFrom(found, o), name: SHAPE_NAMES[found.kind] } : null;
}

/** Swaps the stroke for the shape as its own undo step, so Undo brings the drawing back. */
export function applyShape(sug: Suggestion) {
  s().commit((p) => (p.objects[sug.id] ? { ...p, objects: { ...p.objects, [sug.id]: sug.obj } } : p));
  s().select([sug.id]);
}

/** Hands the keyboard back to the canvas after a panel button was clicked. */
const releaseFocus = () => (document.activeElement as HTMLElement | null)?.blur?.();

/** Places a library item centred on a world point. */
export function insertItem(item: LibraryItem, at: { x: number; y: number }) {
  const n = Object.values(s().page().objects).filter((o) => o.name.startsWith(item.name)).length + 1;
  const o = libraryObject(item, Math.round(at.x - item.w / 2), Math.round(at.y - item.h / 2));
  o.name = `${item.name} ${n}`;
  s().commit((p) => cmd.addObj(p, o));
  s().setTool('select');
  s().select([o.id]);
  releaseFocus();
}

/** Adds a child or sibling topic to a mind map and re-tidies it, as one undo step. */
export function growMind(from: string, as: 'child' | 'sibling'): string | null {
  if (!isMind(s().page().objects[from])) return null;
  let id = '';
  s().commit((p) => {
    const r = addMindNode(p, from, as);
    id = r.id;
    return layoutMind(r.page, mindRoot(r.page, from));
  });
  s().select([id]);
  releaseFocus();
  return id;
}

export const tidyMind = (from: string) => s().commit((p) => layoutMind(p, mindRoot(p, from)));

/** Lays out the selected shapes, or every connected shape on the page. */
export function autoLayout(direction: 'down' | 'right' | 'tree' | 'radial') {
  const page = s().page();
  let ids = s().selection.filter((i) => page.objects[i] && !page.objects[i].conn);
  if (ids.length < 2)
    ids = [...new Set(Object.values(page.objects).flatMap((o) => (o.conn ? [o.conn.a.id, o.conn.b.id] : [])).filter((i): i is string => !!i && !!page.objects[i]))];
  if (ids.length < 2) return false;
  s().commit((p) => (direction === 'tree' ? tree(p, ids, 'down') : direction === 'radial' ? radial(p, ids) : layered(p, ids, direction)));
  return true;
}

/** Opens node editing, converting the shape to a path first if need be. */
export function editPath(id: string): boolean {
  const o = s().page().objects[id];
  if (!o || o.locked || o.sourceId) return false;
  if (o.type !== 'vector') {
    const path = toPath(o);
    if (!path) return false;
    s().commit((p) => ({ ...p, objects: { ...p.objects, [id]: path } }));
  }
  s().setTool('select');
  s().select([id]);
  useEditor.setState({ nodes: { id, sel: null }, entered: s().page().objects[id].parentId });
  return true;
}

export async function runBoolean(op: BooleanOp): Promise<boolean> {
  const { doc, selection } = s();
  const result = await booleanOp(s().page(), selection, op);
  // The geometry loads on first use; drop the result if the drawing changed meanwhile.
  if (!result || s().doc !== doc) return false;
  s().commit(() => result.page);
  s().select([result.id]);
  return true;
}

export function makeComponent() {
  const made = createComponent(s().page(), s().selection);
  if (!made) return false;
  s().commit(() => made.page);
  s().select([made.id]);
  return true;
}

export function insertInstance(masterId: string, at: { x: number; y: number }) {
  const home = s().doc.pages.find((p) => p.objects[masterId]);
  const master = home?.objects[masterId];
  if (!home || !master) return;
  const copy = instantiate(s().page(), masterId, { x: Math.round(at.x - master.width / 2), y: Math.round(at.y - master.height / 2) }, home);
  if (!copy) return;
  s().commit(() => copy.page);
  s().setTool('select');
  s().select([copy.id]);
  releaseFocus();
}

export const detachInstance = (id: string) => s().commit((p) => detach(p, id));

export function quickAddShape(from: string, side: Direction): string | null {
  const made = quickAdd(s().page(), from, side);
  if (!made) return null;
  s().commit(() => made.page);
  s().select([made.id]);
  releaseFocus();
  return made.id;
}

let copiedStyle: Style | null = null;
export const hasCopiedStyle = () => !!copiedStyle;
export function copyStyle() {
  const o = s().page().objects[s().selection[0]];
  if (o) copiedStyle = styleOf(o);
  return !!o;
}
export function applyCopiedStyle() {
  const style = copiedStyle, ids = s().selection;
  if (style && ids.length) s().commit((p) => pasteStyle(p, ids, style));
}

/** Groups the selection so that the object at the bottom clips the rest. */
export function maskSelection(): boolean {
  const r = cmd.group(s().page(), s().selection);
  if (!r.id) return false;
  s().commit(() => cmd.patch(r.page, [r.id!], () => ({ mask: true, name: 'Mask group' })));
  s().select([r.id]);
  return true;
}

export function bendTextOntoPath(): boolean {
  const page = s().page(), sel = s().selection;
  const text = sel.find((i) => page.objects[i]?.type === 'text'), path = sel.find((i) => i !== text);
  const next = sel.length === 2 && text && path ? textOnPath(page, text, path) : null;
  if (!next) return false;
  s().commit(() => next);
  s().select([text!]);
  return true;
}

export function insertTable(cells: string[][] | undefined, at: { x: number; y: number }) {
  const made = tableObject(0, 0, cells);
  made.x = Math.round(at.x - made.width / 2);
  made.y = Math.round(at.y - made.height / 2);
  s().commit((p) => cmd.addObj(p, made));
  s().setTool('select');
  s().select([made.id]);
  releaseFocus();
}

/** Keeps a file in the project and places a card for it. */
export async function attachFile(file: File, at: { x: number; y: number }) {
  const meta = await storeAsset(file, file.name.slice(0, 120));
  const card = attachmentObject(meta, Math.round(at.x - 110), Math.round(at.y - 32));
  s().commitDoc((d) => ({ ...d, assets: { ...d.assets, [meta.id]: meta } }));
  s().commit((p) => cmd.addObj(p, card));
  s().setTool('select');
  s().select([card.id]);
}

export async function importPdf(file: File, at: { x: number; y: number }, progress: (done: number, total: number) => void) {
  const { pages, assets, total } = await readPdf(file, progress);
  const made = pageObjects(file.name.replace(/\.pdf$/i, '').slice(0, 80), pages, { x: Math.round(at.x - pages[0].width / 2), y: Math.round(at.y - pages[0].height / 2) });
  s().commitDoc((d) => ({ ...d, assets: { ...d.assets, ...Object.fromEntries(assets.map((a) => [a.id, a])) } }));
  s().commit((p) => made.reduce((page, o) => cmd.addObj(page, o.children ? { ...o, children: [] } : o), p));
  s().setTool('select');
  return { imported: pages.length, total };
}

/** Places the shapes of an SVG as one group centred on a point, or over the picture it replaces. */
export function insertSvgShapes(source: string, at: { x: number; y: number }, replace?: Obj) {
  let shapes = svgShapes(parseSvg(source));
  if (!shapes.length) throw new Error('That SVG has no shapes that can be edited.');
  let probe = createPage();
  for (const o of shapes) probe = cmd.addObj(probe, o);
  const b = selectionBounds(probe, probe.order)!;
  const sx = replace ? replace.width / b.width : 1, sy = replace ? replace.height / b.height : 1;
  const x = replace ? replace.x : Math.round(at.x - b.width / 2), y = replace ? replace.y : Math.round(at.y - b.height / 2);
  shapes = shapes.map((o) => ({ ...o, x: x + (o.x - b.x) * sx, y: y + (o.y - b.y) * sy, width: o.width * sx, height: o.height * sy }));
  let id = shapes[0].id;
  s().commit((p) => {
    let next = replace ? cmd.remove(p, [replace.id]) : p;
    for (const o of shapes) next = cmd.addObj(next, o);
    if (shapes.length > 1) {
      const grouped = cmd.group(next, shapes.map((o) => o.id));
      next = grouped.page;
      id = grouped.id!;
    }
    return next;
  });
  s().setTool('select');
  s().select([id]);
}
