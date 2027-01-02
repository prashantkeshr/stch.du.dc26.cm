import { dxfToSvg } from '../model/dxf';
import { importFrames } from './frameImport';
import { MENU_TOOLS, MODE_NAMES, MODE_TOOL, firstMode, inMenu, inRail, type Mode } from '../model/modes';
import { arrange, columnsFor, moveOnto, step } from '../model/toolbar';
import { PrintDialog } from './PrintDialog';
import { fromExcalidraw } from '../export/excalidraw';
import { exportGif, exportPptx } from '../export/deck';
import { attachFile, importPdf, insertSvgShapes } from '../store/editor';
import { addComment } from '../model/session';
import { Workshop } from './Session';
import { insertTable } from '../store/editor';
import { fromDrawioPages, toDrawio } from '../export/drawio';
import { groupNotes, takeShape } from '../model/boards';
import { inkToText } from '../model/ink';
import { ScanDialog } from './ScanDialog';
import { CustomiseDialog } from './CustomiseDialog';
import { cutWithLine, exportMyShapes, importShapes, readAloud, traceSelected, voiceType } from './shapeActions';
import { HelpDialog } from './HelpDialog';
import { ToolHint } from './ToolHint';
import { flipObjects, sameAs } from '../model/design';
import { PenDialog } from './PenDialog';
import { joinNetwork } from '../model/path';
import { ActionsDialog } from './ActionsDialog';
import { CAMERA_FILE, batchExport, cameraPicture, combinePictures, exportPsd, exportTiff, importPsd } from './studioActions';
import { StepsDialog } from './StepsDialog';
import { MakeDialog } from './MakeDialog';
import { FindDialog } from './FindDialog';
import { MotionDialog } from './MotionDialog';
import { applyAccent, loadUi, saveUi, type Ui } from '../ui/custom';
import { ColourIdeasDialog, TextDiagramDialog } from './SmartDialogs';
import { exportHtml, pageImages } from '../export/exporter';
import { PAPERS, type Paper } from '../export/paper';
import { slides } from '../model/slides';
import { Player } from './Player';
import { assignKey, loadKeys, resetKeys, saveKeys, type Keys } from '../ui/keys';
import { applyCopiedStyle, copyStyle, hasCopiedStyle } from '../store/editor';
import { LIBRARY } from '../model/library';
import { BOOLEAN_OPS, booleanOperands } from '../model/boolean';
import { addPage, autoLayout, makeComponent, runBoolean } from '../store/editor';
import { CommandPalette, type Command } from './CommandPalette';
import { Tips } from './Overlays';
import { isMind } from '../model/mind';
import { growMind, insertItem, insertInstance } from '../store/editor';
import { deleteSelectedNode, finishPen, pen } from './vectorTools';
import { editObject, parentOf } from './interaction';
import { assignCombo, comboFor, comboOf, COMMAND_KEYS, loadCombos, pressOf, saveCombos, translate } from '../model/keymap';
import { describeSelection, nextObject } from '../model/a11y';
import { editLabel, textDraft } from './interaction';
import { createContext, useContext, lazy, Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  ArrowUpRight, BringToFront, Circle, ClipboardPaste, Copy, CopyPlus, Download, Eraser, Frame, Group, Hand,
  Highlighter, History, ImagePlus, Images, Keyboard, Lasso, Layers as LayersIcon, Lock, Menu as MenuIcon, Minus, Monitor,
  Moon, MousePointer2, LayoutGrid, X, Share2, Smile, ListChecks, ChartColumn, SwatchBook, Signature, Columns3, BookmarkPlus, CaseSensitive, ScanLine, SlidersHorizontal, Blocks, Replace, Clapperboard, Mic, Volume2, Slice, PaintBucket, Pointer, PanelRight, Pencil, Redo2, Save, Scissors, SendToBack, Square, Star, Sun, Trash2, Triangle, Type,
  PenTool, FileUp, Paperclip, MessageSquare, Timer, Table, Lightbulb, Play, Wand2, Palette, Paintbrush, PaintRoller, Search, Shapes, Spline, StickyNote, Undo2, Ungroup, ZoomIn, ZoomOut, EyeOff, ArrowUp, ArrowDown, FileDown, CircleHelp, FlipHorizontal2, FlipVertical2, type LucideIcon, Map as MapIcon, Code, Box as Box3d, PersonStanding, Waves, Blend, PictureInPicture2, FileImage, Printer, Brush as BrushIcon } from 'lucide-react';
import { textStyle, createObj, uid } from '../model/factory';
import { contains } from '../model/geometry';
import { selectionBounds } from '../model/tree';
import { validateDoc } from '../model/validate';
import type { Obj, Point } from '../model/types';
import { download, exportImage, exportPdf, pdfTargets, renderCanvas, target, type Format, type Scope } from '../export/exporter';
import { toJsonFile, toZipFile } from '../export/project';
import { fetchImage, type Media } from '../media/senses';
import { storeImage } from '../storage/assets';
import { addVersion, ConflictError, listVersions, saveDoc, type VersionRow } from '../storage/db';
import * as cmd from '../store/commands';
import {
  copySelection, deleteSelection, duplicateSelection, groupSelection, orderSelection, pasteClip, toggleFlag,
  ungroupSelection, useEditor, type Clip, type Tool,
} from '../store/editor';
import { Dialog, fail, IconButton, Item, Menu, toast, type ThemeName } from '../ui/controls';
import { applyDraft, dropDraft, readDraft } from '../model/draft';
import { ShareDialog } from './ShareDialog';
import { ReferenceWindow } from './ReferenceWindow';
import { CodeDialog } from './CodeDialog';
import { MapDialog } from './MapDialog';
import { SolidDialog } from './SolidDialog';
import { FigureDialog } from './FigureDialog';
import { MeshDialog, WarpTextDialog } from './ArtDialogs';
import { BoardCheck } from './BoardCheck';
import { HEIC_FILE, heicPicture } from './heic';
import { BrandDialog, ChartDialog } from './StudioDialogs';
// Loaded when first opened: it carries the whole icon set.
const IconDialog = lazy(() => import('./IconDialog'));
import { Canvas, fitAll, viewCenter, zoomTo } from './Canvas';
import { Inspector } from './Inspector';
import { Layers, LibraryPanel, MediaPanel, Minimap, PageTabs } from './Panels';

const TOOLS: [Tool, LucideIcon, string, string][][] = [
  [['select', MousePointer2, 'Select', 'V'], ['lasso', Lasso, 'Lasso select', 'Q'], ['pan', Hand, 'Pan', 'H']],
  [['pencil', Pencil, 'Pencil', 'P'], ['highlighter', Highlighter, 'Highlighter', 'M'], ['paint', BrushIcon, 'Paint layer', 'I'], ['eraser', Eraser, 'Eraser', 'E'], ['cutter', Scissors, 'Cut tool', 'X'], ['bucket', PaintBucket, 'Fill bucket', 'K'], ['laser', Pointer, 'Laser pointer', 'J']],
  [['rect', Square, 'Rectangle', 'R'], ['ellipse', Circle, 'Ellipse', 'O'], ['polygon', Triangle, 'Polygon', 'Y'], ['star', Star, 'Star', 'S'], ['line', Minus, 'Line', 'L'], ['arrow', ArrowUpRight, 'Arrow', 'A']],
  [['pen', PenTool, 'Pen (Bézier)', 'B'], ['text', Type, 'Text', 'T'], ['sticky', StickyNote, 'Sticky note', 'N'], ['connector', Spline, 'Connector', 'C'], ['frame', Frame, 'Frame', 'F']],
];
const EXTRAS = ['image', 'shapes', 'handwriting', 'icons', 'media', 'layers'];
/** Menu entries that also have a toolbar button, in groups: making things, changing them, and getting them in and out. */
const MORE_TOOLS: [string, LucideIcon][][] = [
  [['table', Table], ['textDiagram', Wand2], ['chart', ChartColumn], ['maps', MapIcon], ['code', Code], ['solid', Box3d], ['figure', PersonStanding], ['make', Blocks]],
  [['warp', Waves], ['mesh', Blend], ['trace', Spline], ['cut', Slice], ['find', Replace], ['colours', Palette], ['brand', SwatchBook], ['comment', MessageSquare]],
  [['timer', Timer], ['reference', PictureInPicture2], ['motion', Clapperboard], ['scan', ScanLine], ['voice', Mic], ['psd', FileImage], ['print', Printer]],
];
const DEFAULT_BAR = [...TOOLS.map((g) => g.map((t) => t[0] as string)), EXTRAS, ...MORE_TOOLS.map((g) => g.map(([id]) => id))];
const keyOf = (id: string) => comboFor(loadCombos(), id).replace('Ctrl+', mod);
const DEFAULT_KEYS: Keys = Object.fromEntries(TOOLS.flat().map(([t, , , k]) => [t, k]));
const mod = /Mac|iP(ad|hone)/.test(navigator.platform) ? '⌘' : 'Ctrl+';

let internalClip: Clip | null = null;

const ModeContext = createContext<Mode>('all');
/** A main menu entry, left out in modes it does not belong to. */
function ModeItem(props: React.ComponentProps<typeof Item>) {
  return inMenu(useContext(ModeContext), props.label) ? <Item {...props} /> : null;
}

async function insertImage(file: Blob, name: string, at: Point, extra: { credit?: string; source?: string } = {}) {
  const meta = await storeImage(file, name, extra);
  const s = useEditor.getState();
  const k = Math.min(1, (s.size.width * 0.6) / s.view.zoom / meta.width, (s.size.height * 0.6) / s.view.zoom / meta.height);
  const o = createObj('image', {
    name: name.replace(/\.\w+$/, '').slice(0, 60), assetId: meta.id,
    x: at.x - (meta.width * k) / 2, y: at.y - (meta.height * k) / 2, width: meta.width * k, height: meta.height * k,
  });
  const page = s.page();
  const frame = [...page.order].reverse().find((id) => page.objects[id].type === 'frame' && !page.objects[id].locked && contains(page.objects[id], at)) ?? null;
  // One step: register the asset and place it.
  s.commitDoc((d) => ({
    ...d, updatedAt: Date.now(), assets: { ...d.assets, [meta.id]: meta },
    pages: d.pages.map((p) => (p.id === d.activePageId ? cmd.addObj(p, o, frame) : p)),
  }));
  s.setTool('select');
  s.select([o.id]);
}

function pasteText(text: string) {
  const o: Obj = createObj('text');
  const c = viewCenter();
  o.text = { ...o.text!, content: text.slice(0, 20000) };
  Object.assign(o, { x: c.x - 160, y: c.y, width: 320, height: 26 * Math.max(1, o.text.content.split('\n').length) });
  useEditor.getState().commit((p) => cmd.addObj(p, o));
  useEditor.getState().select([o.id]);
}

type Status = 'saved' | 'saving' | 'unsaved' | 'error';

/** Debounced autosave with a revision check; flushes when the tab is hidden. */
function useAutosave(initialRev: number) {
  const [status, setStatus] = useState<Status>('saved');
  const rev = useRef(initialRev);
  const saved = useRef(useEditor.getState().doc);
  const timer = useRef(0);
  const chain = useRef(Promise.resolve());
  const lastThumb = useRef(0);
  // A project that has never been edited has no thumbnail yet.
  const thumbed = useRef(initialRev > 1 ? useEditor.getState().doc : null);
  const lastVersion = useRef(Date.now());
  const blocked = useRef(false);

  const flush = useCallback((force = false) => {
    clearTimeout(timer.current);
    timer.current = 0;
    chain.current = chain.current.then(async () => {
      const { doc, base } = useEditor.getState();
      // Never write an unchanged document: a second tab would see a false conflict.
      if (blocked.current || base || (doc === saved.current && (!force || doc === thumbed.current))) return;
      setStatus('saving');
      try {
        let thumb: string | undefined;
        if (force || Date.now() - lastThumb.current > 8000) {
          const t = target(doc.pages[0], 'page', []);
          if (t) {
            const c = await renderCanvas(t, Math.min(1, 360 / t.box.width, 240 / t.box.height), doc.pages[0].background ?? '#ffffff');
            thumb = c.toDataURL('image/webp', 0.8);
          } else thumb = '';
          lastThumb.current = Date.now();
          thumbed.current = doc;
        }
        rev.current = await saveDoc(doc, rev.current, thumb);
        saved.current = doc;
        setStatus(useEditor.getState().doc === doc ? 'saved' : 'unsaved');
        if (Date.now() - lastVersion.current > 10 * 60_000) {
          lastVersion.current = Date.now();
          await addVersion(doc, 'Automatic');
        }
      } catch (e) {
        setStatus('error');
        if (e instanceof ConflictError) blocked.current = true;
        fail(e instanceof DOMException && e.name === 'QuotaExceededError' ? new Error('Browser storage is full. Export this project, then delete ones you no longer need.') : e);
      }
    });
    return chain.current;
  }, []);

  useLayoutEffect(() => {
    const unsub = useEditor.subscribe((s, p) => {
      if (s.doc !== p.doc && s.doc !== saved.current && !s.base) schedule();
      else if (!s.base && p.base && s.doc !== saved.current) schedule();
    });
    function schedule() {
      setStatus('unsaved');
      clearTimeout(timer.current);
      timer.current = window.setTimeout(() => flush(), 600);
    }
    const hide = () => document.visibilityState === 'hidden' && void flush(true);
    const warn = (e: BeforeUnloadEvent) => {
      if (useEditor.getState().doc !== saved.current) { void flush(); e.preventDefault(); }
    };
    document.addEventListener('visibilitychange', hide);
    addEventListener('beforeunload', warn);
    return () => {
      unsub();
      document.removeEventListener('visibilitychange', hide);
      removeEventListener('beforeunload', warn);
      void flush(true);
    };
  }, [flush]);

  return { status, flush };
}

type Overlay = 'export' | 'history' | 'keys' | null;

export function Editor({ rev, onExit, theme, setTheme }: { rev: number; onExit: () => void; theme: ThemeName; setTheme: (t: ThemeName) => void }) {
  // Held while a drawing is open, so pictures its undo history may need are not cleared away elsewhere.
  useEffect(() => {
    let release = () => {};
    void navigator.locks?.request('dsketch-editing', { mode: 'shared' }, () => new Promise<void>((done) => { release = done; }));
    return () => release();
  }, []);
  const name = useEditor((s) => s.doc.name);
  const tool = useEditor((s) => s.tool);
  const zoom = useEditor((s) => s.view.zoom);
  const canUndo = useEditor((s) => s.past.length > 0);
  const canRedo = useEditor((s) => s.future.length > 0);
  const hasSel = useEditor((s) => s.selection.length > 0);
  const minimap = useEditor((s) => s.prefs.minimap);
  const { status, flush } = useAutosave(rev);
  const [dock, setDock] = useState<'layers' | 'media' | 'shapes' | null>(() => (innerWidth > 900 ? (loadUi().layout ? loadUi().layout!.dock : 'layers') : null));
  const [inspector, setInspector] = useState(() => innerWidth > 900 && (loadUi().layout?.inspector ?? true));
  const [ui, setUi] = useState(() => {
    const saved = loadUi();
    if (!saved.mode) {
      saved.mode = firstMode(localStorage.getItem('dsketch:tour') === 'done');
      saveUi(saved);
    }
    return saved;
  });
  const mode: Mode = ui.mode ?? 'all';
  const [screen, setScreen] = useState(() => ({ width: innerWidth, height: innerHeight }));
  useEffect(() => {
    const measure = () => setScreen({ width: innerWidth, height: innerHeight });
    addEventListener('resize', measure);
    return () => removeEventListener('resize', measure);
  }, []);
  const phone = screen.width <= 600;
  // Two columns, or as many more as it takes to keep every tool in view, unless a number was chosen.
  const bar = arrange(DEFAULT_BAR, ui.bar);
  const columns = ui.columns ?? columnsFor(bar.map((group) => group.filter((id) => inRail(mode, id) && !ui.hidden?.includes(id)).length), screen.height);
  const [help, setHelp] = useState(false);
  const [customising, setCustomising] = useState(false);
  const [penSetup, setPenSetup] = useState(false);
  const [showActions, setShowActions] = useState(false);
  const psdInput = useRef<HTMLInputElement>(null);
  const [showSteps, setShowSteps] = useState(false);
  const [extra, setExtra] = useState<'make' | 'find' | 'motion' | 'code' | 'map' | 'solid' | 'figure' | 'warp' | 'mesh' | null>(null);
  const [reference, setReference] = useState(false);
  const shapePick = useRef<HTMLInputElement>(null);
  const changeUi = (next: Ui) => { saveUi(next); setUi(next); };
  // Panels step back while a stroke is being drawn, and return when the pointer lifts.
  useEffect(() => {
    if (ui.steady) return;
    let from: Point | null = null;
    const editor = () => document.querySelector('.editor');
    const down = (e: PointerEvent) => {
      const drawing = ['pencil', 'highlighter', 'eraser', 'laser'].includes(useEditor.getState().tool);
      from = drawing && e.target instanceof HTMLCanvasElement && e.target.closest('.stage') && e.button === 0 ? { x: e.clientX, y: e.clientY } : null;
    };
    const move = (e: PointerEvent) => { if (from && Math.hypot(e.clientX - from.x, e.clientY - from.y) > 12) editor()?.classList.add('drawing'); };
    const up = () => { from = null; editor()?.classList.remove('drawing'); };
    const list = [['pointerdown', down], ['pointermove', move], ['pointerup', up], ['pointercancel', up], ['blur', up]] as const;
    list.forEach(([type, fn]) => addEventListener(type, fn as EventListener, true));
    return () => { up(); list.forEach(([type, fn]) => removeEventListener(type, fn as EventListener, true)); };
  }, [ui.steady]);
  const setMode = (next: Mode) => {
    changeUi({ ...ui, mode: next });
    if (next !== 'all') useEditor.getState().setTool(MODE_TOOL[next]);
  };
  useEffect(() => applyAccent(ui.accent), [ui.accent]);
  const quickRef = useRef<(digit: string) => boolean>(() => false);
  const [dialog, setDialog] = useState<Overlay>(null);
  const [mainMenu, setMainMenu] = useState<Point | null>(null);
  const [context, setContext] = useState<Point | null>(null);
  const [zoomMenu, setZoomMenu] = useState<Point | null>(null);
  const filePick = useRef<HTMLInputElement>(null);
  const attachPick = useRef<HTMLInputElement>(null);
  const framePick = useRef<HTMLInputElement>(null);
  const dxfPick = useRef<HTMLInputElement>(null);
  const pdfPick = useRef<HTMLInputElement>(null);
  const svgPick = useRef<HTMLInputElement>(null);
  const [allTools, setAllTools] = useState(false);
  const [icons, setIcons] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [studio, setStudio] = useState<'chart' | 'brand' | null>(null);
  const [checking, setChecking] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [palette, setPalette] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [workshop, setWorkshop] = useState(false);
  const [printing, setPrinting] = useState(false);
  const comment = () => {
    const centre = viewCenter();
    useEditor.getState().commit((p) => addComment(p, { x: Math.round(centre.x), y: Math.round(centre.y) }, ''));
    useEditor.setState({ comment: useEditor.getState().page().comments!.at(-1)!.id });
  };
  const [smart, setSmart] = useState<'text' | 'colours' | null>(null);
  const drawioPick = useRef<HTMLInputElement>(null);
  /** An imported diagram arrives on its own page, so nothing already drawn is disturbed. */
  const importDrawio = async (file: File) => {
    try {
      const source = await file.text();
      const read = /\.excalidraw(lib)?$/i.test(file.name) ? [fromExcalidraw(source)] : fromDrawioPages(source);
      const stem = file.name.replace(/\.(drawio|xml|excalidraw|excalidrawlib)$/i, '').slice(0, 120);
      const pages = read.length === 1 ? [{ ...read[0], name: stem }] : read;
      useEditor.getState().commitDoc((d) => ({ ...d, pages: [...d.pages, ...pages], activePageId: pages[0].id }));
      useEditor.getState().select([]);
      requestAnimationFrame(() => fitAll());
    } catch (e) { fail(e); }
  };
  const present = () => {
    if (slides(useEditor.getState().page()).length) setPlaying(true);
    else toast('Add a frame first (F). Each frame becomes one slide.');
  };
  const [tips, setTips] = useState(() => localStorage.getItem('dsketch:tour') !== 'done');
  const closeTips = () => { localStorage.setItem('dsketch:tour', 'done'); setTips(false); };

  const addDxf = async (f: File, at: Point) => {
    if (f.size > 20e6) throw new Error('That DXF is larger than 20 MB.');
    insertSvgShapes(dxfToSvg(await f.text()), at);
  };
  const addFiles = useCallback(async (files: File[], at: Point) => {
    for (const [i, f] of files.entries()) {
      const here = { x: at.x + i * 24, y: at.y + i * 24 };
      // Pictures are placed; anything else is attached as a card.
      try {
        if (/\.dxf$/i.test(f.name)) await addDxf(f, here);
        else if (HEIC_FILE.test(f.name) || /^image\/hei[cf]/.test(f.type)) {
          toast('Opening the HEIC photo…');
          await insertImage(await heicPicture(f), f.name, here);
        } else if (f.type === 'application/pdf' || /\.(pdf|ai)$/i.test(f.name)) {
          // Illustrator files can be read when they carry a PDF inside.
          if (/\.ai$/i.test(f.name) && (await f.slice(0, 5).text()) !== '%PDF-') throw new Error('This Illustrator file has no PDF inside. In Illustrator, save it with “Create PDF Compatible File” ticked.');
          const r = await importPdf(f, here, (done, total) => toast(`Importing page ${done} of ${total}…`));
          toast(r.total > r.imported ? `Imported the first ${r.imported} of ${r.total} pages.` : `Imported ${r.imported} page${r.imported === 1 ? '' : 's'}.`);
          fitAll();
        } else if (CAMERA_FILE.test(f.name)) await insertImage(await cameraPicture(f), f.name, here);
        else await (f.type.startsWith('image/') || /\.svg$/i.test(f.name) ? insertImage(f, f.name, here) : attachFile(f, here));
      } catch (e) { fail(e); }
    }
  }, []);
  const addMedia = useCallback(async (m: Media) => {
    try {
      await insertImage(await fetchImage(m.full), m.title, viewCenter(), { credit: m.creator || undefined, source: 'Senses / Pixabay' });
      if (innerWidth <= 900) setDock(null);
    } catch (e) { fail(e); }
  }, []);
  const openContext = useCallback((p: Point) => setContext(p), []);

  const saveNow = useCallback(async () => {
    await flush(true);
    await addVersion(useEditor.getState().doc, 'Saved by you');
    toast('Saved. A version was added to history.');
  }, [flush]);

  const clipboardCopy = () => {
    internalClip = copySelection() ?? internalClip;
    if (internalClip) void navigator.clipboard?.writeText(JSON.stringify(internalClip)).catch(() => {});
  };

  useLayoutEffect(() => {
    const typing = (e: Event) => !!(e.target as HTMLElement).closest?.('input,textarea,select,dialog,[contenteditable]');
    const onKey = (raw: KeyboardEvent) => {
      // A shortcut the person changed is turned back into the standard one before anything reads it.
      let e = raw;
      const as = (raw.target as HTMLElement).closest?.('dialog,textarea,input,select,[contenteditable]') ? undefined : translate(raw, loadCombos());
      if (as === null) return raw.preventDefault();
      if (as) e = { ...pressOf(as), target: raw.target, preventDefault: () => raw.preventDefault() } as unknown as KeyboardEvent;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k' && !(e.target as HTMLElement).closest?.('dialog,textarea')) {
        e.preventDefault();
        return setPalette(true);
      }
      if (typing(e)) return;
      const s = useEditor.getState();
      const k = e.key.toLowerCase();
      const run = (fn: () => void) => { e.preventDefault(); fn(); };
      // Keys that belong to an outline being drawn or a node being edited.
      if (s.tool === 'pen' && pen.nodes.length) {
        if (k === 'enter' || k === 'escape') return run(() => finishPen(false, parentOf));
        if (k === 'backspace' || k === 'delete' || ((e.ctrlKey || e.metaKey) && k === 'z')) return run(() => { pen.nodes = pen.nodes.slice(0, -1); pen.redraw(); });
      }
      if (s.nodes) {
        if (k === 'escape' || k === 'enter') return run(() => useEditor.setState({ nodes: null }));
        if ((k === 'delete' || k === 'backspace') && s.nodes.sel) return run(() => void deleteSelectedNode());
      }
      // Style copy and paste, before the plain Ctrl combinations. `code` because Alt changes the character.
      if ((e.ctrlKey || e.metaKey) && e.altKey && (e.code === 'KeyC' || e.code === 'KeyV')) {
        return run(() => { if (e.code === 'KeyV') applyCopiedStyle(); else if (copyStyle()) toast('Style copied.'); });
      }
      if (e.ctrlKey || e.metaKey) {
        if (k === 'z') run(() => (e.shiftKey ? s.redo() : s.undo()));
        else if (k === 'y') run(s.redo);
        else if (k === 'a') run(() => { s.setTool('select'); s.select(s.page().order.filter((i) => s.page().objects[i].visible && !s.page().objects[i].locked)); });
        else if (k === 'd') run(duplicateSelection);
        else if (k === 'g') run(() => (e.shiftKey ? ungroupSelection() : groupSelection()));
        else if (k === 's') run(() => void saveNow());
        else if (k === 'e') run(() => setDialog('export'));
        else if (k === 'p') run(() => setPrinting(true));
        else if (k === 'h') run(() => setExtra('find'));
        else if (e.code === 'BracketRight') run(() => orderSelection('front'));
        else if (e.code === 'BracketLeft') run(() => orderSelection('back'));
        else if (k === '=' || k === '+') run(() => zoomTo(s.view.zoom * 1.25));
        else if (k === '-') run(() => zoomTo(s.view.zoom / 1.25));
        else if (k === '0') run(() => zoomTo(1));
        return;
      }
      // Alt with a digit runs a command the person chose.
      if (e.altKey && /^Digit[1-9]$/.test(e.code) && quickRef.current(e.code.slice(5))) return e.preventDefault();
      if (e.shiftKey && e.code === 'Digit1') return run(() => fitAll());
      if (e.shiftKey && e.code === 'Digit2') return run(() => fitAll(true));
      if (keyboardAccess(e, run)) return;
      // Tab and Enter grow a mind map, but never steal keyboard navigation from a focused control.
      if ((k === 'tab' || k === 'enter') && !e.shiftKey && s.selection.length === 1 && !(e.target as HTMLElement).closest?.('button:focus-visible,a') &&
        isMind(s.page().objects[s.selection[0]])) {
        return run(() => {
          const id = growMind(s.selection[0], k === 'tab' ? 'child' : 'sibling');
          if (id) editLabel(useEditor.getState().page().objects[id]);
        });
      }
      if (k === 'delete' || k === 'backspace') return run(deleteSelection);
      if (k === 'escape') return run(() => { useEditor.setState({ entered: null }); s.setTool('select'); s.select([]); });
      if (e.key === '?') return run(() => setDialog('keys'));
      // With the paint brush in hand, the brackets size it and the digits set its strength.
      if (s.tool === 'paint' && (e.code === 'BracketRight' || e.code === 'BracketLeft')) {
        const now = s.prefs.paintSize ?? 24, by = Math.max(1, Math.round(now * 0.15));
        return run(() => s.setPrefs({ paintSize: Math.min(200, Math.max(2, now + (e.code === 'BracketRight' ? by : -by))) }));
      }
      if (s.tool === 'paint' && !e.shiftKey && !e.altKey && /^[0-9]$/.test(e.key)) return run(() => s.setPrefs({ paintStrength: e.key === '0' ? 100 : Number(e.key) * 10 }));
      if (e.code === 'BracketRight') return run(() => orderSelection('forward'));
      if (e.code === 'BracketLeft') return run(() => orderSelection('backward'));
      if (k.startsWith('arrow') && s.selection.length) {
        const d = e.shiftKey ? 10 : 1;
        const [dx, dy] = k === 'arrowleft' ? [-d, 0] : k === 'arrowright' ? [d, 0] : k === 'arrowup' ? [0, -d] : [0, d];
        const movable = s.selection.filter((i) => !s.page().objects[i]?.locked);
        return run(() => s.commit((p) => cmd.move(p, movable, dx, dy)));
      }
      const keys = loadKeys(DEFAULT_KEYS);
      const picked = Object.keys(keys).find((t) => keys[t].toLowerCase() === k);
      if (!e.altKey && picked) run(() => s.setTool(picked as Tool));
    };
    const onCopy = (e: ClipboardEvent) => {
      if (typing(e)) return;
      const clip = copySelection();
      if (!clip) return;
      internalClip = clip;
      e.clipboardData?.setData('text/plain', JSON.stringify(clip));
      e.preventDefault();
      if (e.type === 'cut') deleteSelection();
    };
    const onPaste = (e: ClipboardEvent) => {
      if (typing(e)) return;
      const files = [...(e.clipboardData?.files ?? [])];
      const text = e.clipboardData?.getData('text/plain') ?? '';
      e.preventDefault();
      if (files.length) return void addFiles(files, viewCenter());
      if (text.startsWith('{"dsketch":1')) {
        // Treat clipboard objects as untrusted: run them through the project validator.
        try {
            const clip = JSON.parse(text) as Clip;
            const objects = Object.fromEntries(clip.objects.map((o) => [o.id, o]));
            const page = validateDoc({ pages: [{ id: uid(), objects, order: clip.roots }] }).pages[0];
            const assets = useEditor.getState().doc.assets;
            const list = Object.values(page.objects).filter((o) => !o.assetId || assets[o.assetId]);
            pasteClip({ dsketch: 1, objects: list, roots: page.order });
            if (list.length < Object.keys(page.objects).length) toast('Images from another project were not pasted. Add them again here.');
        } catch { toast('The clipboard contents could not be pasted.'); }
      } else if (text) pasteText(text);
      else if (internalClip) pasteClip(internalClip);
    };
    addEventListener('keydown', onKey);
    addEventListener('copy', onCopy);
    addEventListener('cut', onCopy);
    addEventListener('paste', onPaste);
    return () => {
      removeEventListener('keydown', onKey);
      removeEventListener('copy', onCopy);
      removeEventListener('cut', onCopy);
      removeEventListener('paste', onPaste);
    };
  }, [addFiles, saveNow]);

  // Words that were being typed when the tab closed come back.
  useEffect(() => {
    const draft = readDraft();
    if (!draft) return;
    const s = useEditor.getState();
    if (draft.doc !== s.doc.id) return;
    const next = applyDraft(s.doc, draft);
    dropDraft();
    if (next) { s.commitDoc(() => next); toast('Restored the words you were typing.'); }
  }, []);

  /** Opens a text box in the middle of the view with the writing pad under it. */
  const writeByHand = () => {
    const c = viewCenter();
    useEditor.setState({ handwriting: true, editing: textDraft({ x: c.x - 130, y: c.y - 80 }), tool: 'select', selection: [] });
  };

  const hideNotes = useEditor((s) => !!s.prefs.hideNotes);
  /** Selected notes, or every note on the page. */
  const tidyNotes = () => {
    const s = useEditor.getState(), page = s.page();
    const ids = s.selection.length > 1 ? s.selection : page.order.filter((i) => page.objects[i].name === 'Sticky note');
    if (ids.length < 2) return toast('Add or select at least two sticky notes first.');
    s.commit((p) => groupNotes(p, ids));
  };
  const saveShape = () => {
    const s = useEditor.getState();
    const item = takeShape(s.page(), s.selection, s.page().objects[s.selection[0]]?.name ?? 'Shape');
    if (!item) return toast('Select the shapes to save first. Pictures cannot be saved as shapes.');
    try {
      const saved = JSON.parse(localStorage.getItem('dsketch:shapes') ?? '[]') as unknown[];
      localStorage.setItem('dsketch:shapes', JSON.stringify([...saved, item].slice(-40)));
      toast('Saved. Find it under Icons and stickers.');
    } catch { fail(new Error('There is no room left to save that shape.')); }
  };

  /** Selected pen strokes, or all of them, become typed text. */
  const readInk = () => {
    const s = useEditor.getState(), page = s.page();
    const picked = s.selection.length ? s.selection : Object.keys(page.objects);
    let taught = [];
    try { taught = JSON.parse(localStorage.getItem('dsketch:hand') ?? '[]'); } catch { /* start fresh */ }
    const made = inkToText(page, picked, taught);
    if (!made) return toast('Draw or select some pen strokes first.');
    s.commit(() => made.page);
    s.setTool('select');
    s.select([made.id]);
    toast('Turned into text. Double-click to correct it, or Undo to get the drawing back.');
  };

  const below = (e: React.MouseEvent) => {
    const r = e.currentTarget.getBoundingClientRect();
    return { x: r.left, y: r.bottom + 6 };
  };
  const toggleDock = (d: 'layers' | 'media' | 'shapes') => setDock(dock === d ? null : d);
  const dockName = dock === 'layers' ? 'Layers' : dock === 'media' ? 'Senses media' : 'Diagram shapes';

  /** Built when the search box opens, so it only offers what can be done right now. */
  const commands = (): Command[] => {
    const s = useEditor.getState();
    const page = s.page();
    const sel = s.selection.map((i) => page.objects[i]).filter(Boolean);
    const list: Command[] = [];
    const add = (group: string, title: string, run: () => void, keys?: string, keywords?: string) =>
      list.push({ id: String(list.length), group, title, run, keys, keywords });
    for (const [value, label] of MODE_NAMES) add('View', `Mode: ${label}`, () => setMode(value), undefined, 'workspace persona tools whiteboard sketch studio');
    for (const [tool, , label] of TOOLS.flat()) add('Tool', label, () => useEditor.getState().setTool(tool), loadKeys(DEFAULT_KEYS)[tool]);
    if (sel.length) {
      add('Selection', 'Duplicate selection', duplicateSelection, keyOf('duplicate'), 'copy clone');
      add('Selection', 'Delete selection', deleteSelection, 'Del', 'remove erase');
      if (sel.length > 1) add('Selection', 'Group', groupSelection, keyOf('group'));
      if (sel.some((o) => o.type === 'group')) add('Selection', 'Ungroup', ungroupSelection, keyOf('ungroup'));
      add('Selection', 'Bring to front', () => orderSelection('front'), keyOf('front'), 'layer order');
      add('Selection', 'Send to back', () => orderSelection('back'), keyOf('back'), 'layer order');
      add('Selection', sel[0].locked ? 'Unlock' : 'Lock', () => toggleFlag('locked'));
      add('Selection', sel[0].visible ? 'Hide' : 'Show', () => toggleFlag('visible'));
      add('Selection', 'Copy style', () => void copyStyle(), keyOf('copyStyle'), 'format painter');
      if (hasCopiedStyle()) add('Selection', 'Paste style', applyCopiedStyle, keyOf('pasteStyle'), 'format painter');
      add('Selection', 'Create component', () => { if (!makeComponent()) toast('Those objects cannot become a component.'); }, undefined, 'reuse symbol');
      if (booleanOperands(page, s.selection))
        for (const [op, label] of BOOLEAN_OPS) add('Combine', label, () => void runBoolean(op), undefined, 'boolean merge shapes');
      add('View', 'Zoom to selection', () => fitAll(true), 'Shift+2');
    }
    if (s.past.length) add('Edit', 'Undo', () => useEditor.getState().undo(), keyOf('undo'));
    if (s.future.length) add('Edit', 'Redo', () => useEditor.getState().redo(), keyOf('redo'));
    add('Arrange', 'Auto layout top to bottom', () => { if (!autoLayout('down')) toast('Connect or select at least two shapes first.'); }, undefined, 'tidy diagram');
    add('Arrange', 'Auto layout left to right', () => { if (!autoLayout('right')) toast('Connect or select at least two shapes first.'); }, undefined, 'tidy diagram');
    for (const group of LIBRARY)
      for (const item of group.items) add('Shapes', `Add ${item.name}`, () => insertItem(item, viewCenter()), undefined, group.title.toLowerCase());
    add('Insert', 'Icons and stickers', () => setIcons(true), '', 'symbol clipart badge');
    add('Tools', 'Check board', () => setChecking(true), '', 'spelling grammar layout fonts fit tips');
    add('Insert', 'Handwrite into a text box', writeByHand, '', 'handwriting pen write stylus recognise');
    add('Insert', 'Chart from data', () => setStudio('chart'), '', 'graph column bar pie donut line');
    add('Tools', 'Brand kit', () => setStudio('brand'), '', 'colours fonts logo');
    add('Tools', 'Arrange notes by colour', tidyNotes, '', 'group topic sticky cluster');
    add('Tools', 'Save selection to My shapes', saveShape, '', 'library custom');
    add('Tools', 'Turn drawing into text', readInk, '', 'handwriting convert ink recognise');
    add('Tools', 'Cut with selected line', () => void cutWithLine(), '', 'knife slice split');
    add('Tools', 'Trace picture into shapes', () => void traceSelected(), '', 'vectorise outline image');
    add('Insert', 'Insert and make', () => setExtra('make'), '', 'qr barcode equation maths calendar gantt mockup arc compass offset outline measure footer page number master comic panels speed lines screen tone halftone t-shirt mug poster business card drawing lesson tutorial');
    add('Tools', 'Find and replace', () => setExtra('find'), keyOf('find'), 'search text');
    add('Create', 'Draw with code', () => setExtra('code'), '', 'python turtle css mermaid graphviz dot plantuml illustration');
    add('Create', 'Maps', () => setExtra('map'), '', 'geojson geography choropleth pin route scale');
    add('Create', '3D shapes and depth', () => setExtra('solid'), '', 'solid cube box cylinder sphere extrude model obj');
    add('Create', 'Figure and head references', () => setExtra('figure'), '', 'pose mannequin doll anatomy loomis');
    add('Create', 'Warp text', () => setExtra('warp'), '', 'arch bulge wave lettering word art');
    add('Create', 'Mesh gradient', () => setExtra('mesh'), '', 'colour blend background');
    add('View', 'Reference picture', () => setReference(true), '', 'trace float window');
    add('View', 'Replay, video and recording', () => setExtra('motion'), '', 'animation timeline export webm screen voice record');
    add('Insert', 'Voice typing', () => voiceType(viewCenter()), '', 'dictate speech microphone');
    add('Tools', 'Read aloud', readAloud, '', 'speak text to speech');
    add('File', 'Export my shapes', exportMyShapes, '', 'library share components');
    add('File', 'Import shapes', () => shapePick.current?.click(), '', 'library components');
    add('Insert', 'Scan with camera', () => setScanning(true), '', 'photo document perspective');
    add('File', 'Share', () => setSharing(true), '', 'link qr whatsapp send');
    add('File', 'Print', () => setPrinting(true), keyOf('print'), 'printer paper a4 poster tile crop marks separations pdf');
    add('File', 'Export', () => setDialog('export'), keyOf('export'), 'download png jpeg webp svg pdf image');
    add('File', 'Save version', () => void saveNow(), keyOf('save'));
    add('File', 'Version history', () => setDialog('history'), undefined, 'restore');
    add('File', 'Import image', () => filePick.current?.click(), undefined, 'photo picture upload');
    add('File', 'All projects', () => void flush(true).then(onExit), undefined, 'dashboard home close');
    add('View', 'Zoom to fit', () => fitAll(), 'Shift+1');
    add('View', 'Zoom to 100%', () => zoomTo(1), keyOf('actual'), 'actual size');
    for (const [key, label] of [['grid', 'grid'], ['snap', 'snapping'], ['rulers', 'rulers'], ['minimap', 'minimap'], ['outline', 'outline view'], ['pixels', 'pixel preview']] as const)
      add('View', `${s.prefs[key] ? 'Turn off' : 'Turn on'} ${label}`, () => useEditor.getState().setPrefs({ [key]: !s.prefs[key] }), undefined, 'toggle show hide');
    add('View', 'Layers panel', () => setDock('layers'));
    add('View', 'Diagram shapes panel', () => setDock('shapes'), undefined, 'library flowchart uml');
    add('View', 'Media library panel', () => setDock('media'), undefined, 'senses photos vectors');
    add('View', 'Properties panel', () => setInspector((v) => !v), undefined, 'inspector');
    add('View', 'Light theme', () => setTheme('light'));
    add('View', 'Dark theme', () => setTheme('dark'));
    add('Page', 'New page', () => addPage());
    add('Create', 'Import a GIF or video as frames', () => framePick.current?.click(), undefined, 'animation movie clip');
    add('File', 'Import a DXF drawing', () => dxfPick.current?.click(), undefined, 'cad autocad plan');
    add('Create', 'Import a PDF', () => pdfPick.current?.click(), undefined, 'document pages annotate');
    add('Create', 'Attach a file, audio or video', () => attachPick.current?.click(), undefined, 'embed upload media');
    add('Create', 'Add comment', comment, undefined, 'note review pin feedback');
    add('View', 'Timer and voting', () => setWorkshop(true), undefined, 'workshop countdown vote');
    add('Create', 'Insert table', () => insertTable(undefined, viewCenter()), undefined, 'grid rows columns spreadsheet');
    add('Create', 'Diagram from text', () => setSmart('text'), undefined, 'flowchart mind map outline generate');
    add('Create', 'Colour ideas', () => setSmart('colours'), undefined, 'palette suggest harmony');
    add('File', 'Import draw.io or Excalidraw', () => drawioPick.current?.click(), undefined, 'diagrams.net xml library shapes');
    add('File', 'Import SVG as editable shapes', () => svgPick.current?.click(), undefined, 'vector icon paths');
    add('View', 'Present frames', present, undefined, 'slideshow presentation prototype play');
    add('Help', 'Keyboard shortcuts', () => setDialog('keys'), '?');
    add('Help', 'Show tips', () => setTips(true), undefined, 'tour onboarding guide');
    add('Help', 'Search help', () => setHelp(true), undefined, 'how do i guide');
    add('File', 'Import a PSD', () => psdInput.current?.click(), undefined, 'photoshop layers');
    add('File', 'Export page as PSD', () => void exportPsd().catch(fail), undefined, 'photoshop');
    add('File', 'Export page as TIFF', () => void exportTiff(false).catch(fail), undefined, 'print');
    add('File', 'Export page as CMYK TIFF', () => void exportTiff(true).catch(fail), undefined, 'print four colour inks');
    add('File', 'Export each as PNG', () => void batchExport().catch(fail), undefined, 'batch zip frames');
    add('Edit', 'Actions', () => setShowActions(true), undefined, 'record macro repeat');
    for (const [name, by] of [['Turn view left', -15], ['Turn view right', 15]] as const)
      add('View', name, () => useEditor.getState().setPrefs({ turn: ((useEditor.getState().prefs.turn ?? 0) + by) % 360 }), undefined, 'rotate canvas');
    add('View', 'Flip the view', () => useEditor.getState().setPrefs({ flip: !useEditor.getState().prefs.flip }), undefined, 'mirror horizontal check');
    add('View', 'Level the view', () => useEditor.getState().setPrefs({ turn: 0, flip: false }), undefined, 'rotate canvas straight');
    add('Edit', 'Join into a network', joinSelection, undefined, 'vector network connect shared points');
    add('View', 'Pen and touch', () => setPenSetup(true), undefined, 'stylus tablet writing pad pressure eraser fingers');
    add('View', 'Undo history', () => setShowSteps(true), undefined, 'undo steps go back');
    add('View', 'Customise', () => setCustomising(true), undefined, 'accent colour toolbar layout keys settings');
    return list;
  };
  quickRef.current = (digit) => {
    const found = ui.quick?.[digit] ? commands().find((c) => c.title === ui.quick![digit]) : undefined;
    found?.run();
    return !!found;
  };

  const railItem = (id: string): { icon: LucideIcon; label: string; keys?: string; active?: boolean; run: () => void } => {
    const made = TOOLS.flat().find(([t]) => t === id);
    if (made) return { icon: made[1], label: made[2], keys: loadKeys(DEFAULT_KEYS)[made[0]], active: tool === made[0], run: () => useEditor.getState().setTool(made[0]) };
    if (id === 'image') return { icon: ImagePlus, label: 'Import image', run: () => filePick.current?.click() };
    if (id === 'shapes') return { icon: Shapes, label: 'Diagram shapes', active: dock === 'shapes', run: () => toggleDock('shapes') };
    if (id === 'handwriting') return { icon: Signature, label: 'Handwrite into a text box', run: writeByHand };
    if (id === 'icons') return { icon: Smile, label: 'Icons and stickers', run: () => setIcons(true) };
    if (id === 'media') return { icon: Images, label: 'Senses media library', active: dock === 'media', run: () => toggleDock('media') };
    if (id === 'layers') return { icon: LayersIcon, label: 'Layers', active: dock === 'layers', run: () => toggleDock('layers') };
    const run: Record<string, () => void> = {
      table: () => insertTable(undefined, viewCenter()), textDiagram: () => setSmart('text'), chart: () => setStudio('chart'), maps: () => setExtra('map'), code: () => setExtra('code'),
      solid: () => setExtra('solid'), figure: () => setExtra('figure'), make: () => setExtra('make'), warp: () => setExtra('warp'), mesh: () => setExtra('mesh'),
      trace: () => void traceSelected(), cut: () => void cutWithLine(), find: () => setExtra('find'), colours: () => setSmart('colours'), brand: () => setStudio('brand'),
      comment, timer: () => setWorkshop(true), reference: () => setReference(true), motion: () => setExtra('motion'), scan: () => setScanning(true),
      voice: () => voiceType(viewCenter()), psd: () => psdInput.current?.click(), print: () => setPrinting(true),
    };
    const icon = MORE_TOOLS.flat().find(([x]) => x === id)![1];
    return { icon, label: MENU_TOOLS[id], keys: id === 'print' ? keyOf('print') : undefined, run: run[id] };
  };

  return (
    <div className={`editor${ui.side === 'right' ? ' tools-right' : ''}`} style={{ '--cols': columns } as React.CSSProperties}>
      <a className="skip" href="#canvas" onClick={(e) => { e.preventDefault(); document.getElementById('canvas')?.focus(); }}>Skip to canvas</a>
      <h1 className="sr-only">Dhurta Sketch editor</h1>
      <Announcer />
      <Contents />
      <header className="topbar">
        <button type="button" className="brand" aria-label="Dhurta Sketch: all projects" title="All projects" onClick={async () => { await flush(true); onExit(); }}>
          <img src="./logo.png" alt="" width={28} height={28} />
          <span>Dhurta Sketch</span>
        </button>
        <IconButton icon={MenuIcon} label="Main menu" onClick={(e) => setMainMenu(below(e))} />
        <input
          className="title"
          aria-label="Project name"
          key={name}
          defaultValue={name}
          onBlur={(e) => {
            const v = e.target.value.trim();
            if (v && v !== name) useEditor.getState().commitDoc((d) => ({ ...d, name: v, updatedAt: Date.now() }));
            else e.target.value = name;
          }}
          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
        />
        <span className={`save-state ${status}`} role="status">
          {status === 'saved' ? 'Saved on this device' : status === 'saving' ? 'Saving' : status === 'unsaved' ? 'Unsaved changes' : 'Not saved'}
        </span>
        <div className="modes" role="group" aria-label="Mode">
          {MODE_NAMES.map(([value, label]) => (
            <button key={value} type="button" aria-pressed={mode === value} onClick={() => setMode(value)}>{label}</button>
          ))}
        </div>
        <select className="mode-pick" aria-label="Mode" value={mode} onChange={(e) => setMode(e.target.value as Mode)}>
          {MODE_NAMES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
        <span className="spacer" />
        <IconButton icon={Undo2} label="Undo" keys={keyOf('undo')} disabled={!canUndo} onClick={() => useEditor.getState().undo()} />
        <IconButton icon={Redo2} label="Redo" keys={keyOf('redo')} disabled={!canRedo} onClick={() => useEditor.getState().redo()} />
        <span className="divider wide-only" />
        <span className="wide-only group">
          <IconButton icon={Scissors} label="Cut" keys={`${mod}X`} disabled={!hasSel} onClick={() => { clipboardCopy(); deleteSelection(); }} />
          <IconButton icon={Copy} label="Copy" keys={`${mod}C`} disabled={!hasSel} onClick={clipboardCopy} />
          <IconButton icon={ClipboardPaste} label="Paste copied objects" keys={`${mod}V`} onClick={() => (internalClip ? pasteClip(internalClip) : toast(`Copy something first, or press ${mod}V to paste from another app.`))} />
        </span>
        <span className="wide-only"><IconButton icon={Play} label="Present" onClick={present} /></span>
        <IconButton icon={Search} label="Search commands" keys={keyOf('palette')} onClick={() => setPalette(true)} />
        <span className="divider" />
        <span className="wide-only group">
          <IconButton icon={ZoomOut} label="Zoom out" onClick={() => zoomTo(zoom / 1.25)} />
          <button type="button" className="zoom" aria-label="Zoom options" onClick={(e) => setZoomMenu(below(e))}>{Math.round(zoom * 100)}%</button>
          <IconButton icon={ZoomIn} label="Zoom in" onClick={() => zoomTo(zoom * 1.25)} />
        </span>
        <IconButton icon={theme === 'light' ? Sun : theme === 'dark' ? Moon : Monitor} label={`Theme: ${theme}`} data-theme-btn onClick={() => setTheme(theme === 'system' ? 'light' : theme === 'light' ? 'dark' : 'system')} />
        <IconButton icon={PanelRight} label="Properties panel" active={inspector} onClick={() => setInspector(!inspector)} />
        <span className="wide-only"><IconButton icon={Share2} label="Share" onClick={() => setSharing(true)} /></span>
        <button type="button" className="btn primary" onClick={() => setDialog('export')}><Download size={15} strokeWidth={1.8} aria-hidden /><span>Export</span></button>
      </header>

      <nav className="toolbar" aria-label="Tools">
        <button type="button" className="icon-btn phone-only" aria-label="All tools" title="All tools" onClick={() => setAllTools(true)}><LayoutGrid size={17} strokeWidth={1.8} aria-hidden /></button>
        {!phone && <button type="button" className="bar-cols" aria-label={columns > 1 ? 'Single column toolbar' : 'Two column toolbar'} title={columns > 1 ? 'Single column' : 'Two columns'} onClick={() => changeUi({ ...ui, columns: columns > 1 ? 1 : undefined })}>{columns > 1 ? '«' : '»'}</button>}
        {bar.map((group) => group.filter((id) => (inRail(mode, id) && !ui.hidden?.includes(id)) || tool === id))
          .filter((group) => group.length).map((group) => (
            <div className="tool-group" key={group[0]}>
              {group.map((id) => {
                const item = railItem(id);
                return (
                  <IconButton key={id} icon={item.icon} label={item.label} keys={item.keys} active={item.active} onClick={item.run}
                    draggable={!phone} onDragStart={(e) => e.dataTransfer.setData('text/x-tool', id)} onDragOver={(e) => e.dataTransfer.types.includes('text/x-tool') && e.preventDefault()}
                    onDrop={(e) => { e.preventDefault(); changeUi({ ...ui, bar: moveOnto(arrange(DEFAULT_BAR, ui.bar), e.dataTransfer.getData('text/x-tool'), id) }); }} />
                );
              })}
            </div>
          ))}
        <input ref={filePick} type="file" hidden multiple accept="image/png,image/jpeg,image/webp,image/avif,.dxf,.ai,image/gif,image/svg+xml,.tif,.tiff,.dng,.cr2,.cr3,.nef,.arw,.orf,.rw2,.raf,.pef,.srw,.heic,.heif"
          onChange={(e) => { void addFiles([...(e.target.files ?? [])], viewCenter()); e.target.value = ''; }} />
      </nav>

      {dock && (
        <aside className="dock" aria-label={dockName}>
          <h3>{dockName}</h3>
          {dock === 'layers' ? <Layers /> : dock === 'media' ? <MediaPanel onInsert={addMedia} />
            : <LibraryPanel onInsert={(item) => { insertItem(item, viewCenter()); if (innerWidth <= 900) setDock(null); }}
              onComponent={(id) => { insertInstance(id, viewCenter()); if (innerWidth <= 900) setDock(null); }} />}
        </aside>
      )}

      <main className="stage">
        <ToolHint />
        <Canvas onMenu={openContext} onFiles={addFiles} />
        <PageTabs />
        {minimap && <Minimap />}
        {workshop && <Workshop onClose={() => setWorkshop(false)} />}
        {tips && <Tips onClose={closeTips} />}
      </main>

      {inspector && (
        <aside className="inspector" aria-label="Properties">
          <header className="sheet-head"><h3>Properties</h3><IconButton icon={X} label="Close properties" onClick={() => setInspector(false)} /></header>
          <Inspector />
        </aside>
      )}
      {allTools && (
        <Dialog title="All tools" onClose={() => setAllTools(false)}>
          <label className="field"><span>Mode</span>
            <select aria-label="Mode" value={mode} onChange={(e) => setMode(e.target.value as Mode)}>
              {MODE_NAMES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          <div className="tool-sheet">
            {[...TOOLS.flat().filter(([t]) => inRail(mode, t)).map(([t, icon, label]) => ({ icon, label, run: () => useEditor.getState().setTool(t) })),
              { icon: ImagePlus, label: 'Import image', run: () => filePick.current?.click() },
              { icon: Shapes, label: 'Diagram shapes', run: () => toggleDock('shapes') },
              { icon: Signature, label: 'Handwriting', run: writeByHand },
              { icon: Smile, label: 'Icons', run: () => setIcons(true) },
              { icon: Images, label: 'Media library', run: () => toggleDock('media') },
              { icon: LayersIcon, label: 'Layers', run: () => toggleDock('layers') },
              { icon: PanelRight, label: 'Properties', run: () => setInspector(true) },
              { icon: Table, label: 'Table', run: () => insertTable(undefined, viewCenter()) },
              { icon: Play, label: 'Present', run: present },
              { icon: Share2, label: 'Share', run: () => setSharing(true) },
              { icon: Search, label: 'Search commands', run: () => setPalette(true) },
              ...MORE_TOOLS.flat().filter(([id]) => inRail(mode, id) && id !== 'table').map(([id]) => railItem(id)),
            ].filter(({ label }) => {
              const rail: Record<string, string> = { 'Import image': 'image', 'Diagram shapes': 'shapes', Handwriting: 'handwriting', Icons: 'icons', 'Media library': 'media' };
              return rail[label] ? inRail(mode, rail[label]) : inMenu(mode, label === 'Table' ? 'Insert table' : label === 'Present' ? 'Present frames' : label);
            }).map(({ icon: Icon, label, run }) => (
              <button key={label} type="button" onClick={() => { setAllTools(false); run(); }}>
                <Icon size={20} strokeWidth={1.7} aria-hidden /><span>{label}</span>
              </button>
            ))}
          </div>
        </Dialog>
      )}
      <button type="button" className="mode-chip phone-only" onClick={() => setAllTools(true)}>{MODE_NAMES.find(([value]) => value === mode)![1]} mode</button>
      {dock && <button type="button" className="sheet-close phone-only" aria-label={`Close ${dockName}`} onClick={() => setDock(null)}><X size={16} aria-hidden /></button>}

      {mainMenu && (
        <Menu at={mainMenu} onClose={() => setMainMenu(null)}>
          <ModeContext.Provider value={mode}>
          <ModeItem icon={Save} label="Save version" keys={keyOf('save')} onClick={() => void saveNow()} />
          <ModeItem icon={History} label="Version history" onClick={() => setDialog('history')} />
          <ModeItem icon={CopyPlus} label="Save as a copy" onClick={async () => {
            const d = useEditor.getState().doc;
            const copy = { ...d, id: uid(), name: `${d.name} copy`, createdAt: Date.now(), updatedAt: Date.now() };
            await saveDoc(copy, 0);
            location.hash = `#/p/${copy.id}`;
            toast('You are now editing the copy.');
          }} />
          <hr />
          <ModeItem icon={Printer} label="Print" keys={keyOf('print')} onClick={() => setPrinting(true)} />
          <ModeItem icon={Share2} label="Share by link or QR" onClick={() => setSharing(true)} />
          <ModeItem icon={FileDown} label="Download project (.zip)" onClick={async () => download(await toZipFile(useEditor.getState().doc), `${name}.dsketch.zip`)} />
          <ModeItem icon={FileDown} label="Download project (.json)" onClick={async () => download(await toJsonFile(useEditor.getState().doc), `${name}.dsketch.json`)} />
          <hr />
          <ModeItem icon={Play} label="Present frames" onClick={present} />
          <ModeItem icon={FileDown} label="Export frames as a web page" onClick={async () => {
            const page = useEditor.getState().page();
            if (!slides(page).length) return toast('Add a frame first (F).');
            try { download(await exportHtml(page), `${name}.html`); } catch (e) { fail(e); }
          }} />
          <ModeItem icon={FileUp} label="Import SVG as shapes" onClick={() => svgPick.current?.click()} />
          <ModeItem icon={FileUp} label="Import a PDF" onClick={() => pdfPick.current?.click()} />
          <ModeItem icon={Paperclip} label="Attach a file, audio or video" onClick={() => attachPick.current?.click()} />
          <ModeItem icon={MessageSquare} label="Add comment" onClick={comment} />
          <ModeItem icon={Timer} label="Timer and voting" onClick={() => setWorkshop(true)} />
          <ModeItem icon={Table} label="Insert table" onClick={() => insertTable(undefined, viewCenter())} />
          <ModeItem icon={Wand2} label="Diagram from text" onClick={() => setSmart('text')} />
          <ModeItem icon={Palette} label="Colour ideas" onClick={() => setSmart('colours')} />
          <ModeItem icon={FileUp} label="Import draw.io or Excalidraw" onClick={() => drawioPick.current?.click()} />
          <ModeItem icon={FileDown} label="Export page for draw.io" onClick={async () => { try { const pg = useEditor.getState().page(); download(new Blob([toDrawio(pg, await pageImages(pg))], { type: 'application/xml' }), `${name}.drawio`); } catch (e) { fail(e); } }} />
          <ModeItem icon={ChartColumn} label="Chart from data" onClick={() => setStudio('chart')} />
          <ModeItem icon={SwatchBook} label="Brand kit" onClick={() => setStudio('brand')} />
          <ModeItem icon={FileDown} label="Import a PSD" onClick={() => psdInput.current?.click()} />
          <ModeItem icon={FileDown} label="Export page as PSD" onClick={() => void exportPsd().catch(fail)} />
          <ModeItem icon={FileDown} label="Export page as TIFF" onClick={() => void exportTiff(false).catch(fail)} />
          <ModeItem icon={FileDown} label="Export page as CMYK TIFF" onClick={() => void exportTiff(true).catch(fail)} />
          <ModeItem icon={FileDown} label="Export each as PNG (.zip)" onClick={() => void batchExport().catch(fail)} />
          <ModeItem icon={Shapes} label="Join pictures as panorama" onClick={() => void combinePictures('panorama').catch(fail)} />
          <ModeItem icon={Shapes} label="Focus stack pictures" onClick={() => void combinePictures('focus').catch(fail)} />
          <ModeItem icon={Shapes} label="Merge exposures (HDR)" onClick={() => void combinePictures('hdr').catch(fail)} />
          <ModeItem icon={Shapes} label="Join into a network" onClick={joinSelection} />
          <ModeItem icon={History} label="Actions" onClick={() => setShowActions(true)} />
          <ModeItem icon={SlidersHorizontal} label="Customise" onClick={() => setCustomising(true)} />
          <ModeItem icon={PenTool} label="Pen and touch" onClick={() => setPenSetup(true)} />
          <ModeItem icon={History} label="Undo history" onClick={() => setShowSteps(true)} />
          <ModeItem icon={Columns3} label="Arrange notes by colour" onClick={tidyNotes} />
          <ModeItem icon={EyeOff} label={hideNotes ? 'Show note words' : 'Hide note words'} onClick={() => useEditor.getState().setPrefs({ hideNotes: !hideNotes })} />
          <ModeItem icon={BookmarkPlus} label="Save selection to My shapes" onClick={saveShape} />
          <ModeItem icon={CaseSensitive} label="Turn drawing into text" onClick={readInk} />
          <ModeItem icon={Slice} label="Cut with selected line" onClick={() => void cutWithLine()} />
          <ModeItem icon={Spline} label="Trace picture into shapes" onClick={() => void traceSelected()} />
          <ModeItem icon={Blocks} label="Insert and make" onClick={() => setExtra('make')} />
          <ModeItem icon={Replace} label="Find and replace" keys={keyOf('find')} onClick={() => setExtra('find')} />
          <ModeItem icon={Blocks} label="Draw with code" onClick={() => setExtra('code')} />
          <ModeItem icon={Table} label="Maps" onClick={() => setExtra('map')} />
          <ModeItem icon={Blocks} label="3D shapes and depth" onClick={() => setExtra('solid')} />
          <ModeItem icon={Images} label="Figure and head references" onClick={() => setExtra('figure')} />
          <ModeItem icon={Blocks} label="Warp text" onClick={() => setExtra('warp')} />
          <ModeItem icon={Blocks} label="Mesh gradient" onClick={() => setExtra('mesh')} />
          <ModeItem icon={Images} label="Reference picture" onClick={() => setReference(true)} />
          <ModeItem icon={Clapperboard} label="Replay, video and recording" onClick={() => setExtra('motion')} />
          <ModeItem icon={Mic} label="Voice typing" onClick={() => voiceType(viewCenter())} />
          <ModeItem icon={Volume2} label="Read aloud" onClick={readAloud} />
          <ModeItem icon={FileDown} label="Export my shapes" onClick={exportMyShapes} />
          <ModeItem icon={FileUp} label="Import shapes" onClick={() => shapePick.current?.click()} />
          <ModeItem icon={ScanLine} label="Scan with camera" onClick={() => setScanning(true)} />
          <ModeItem icon={ListChecks} label="Check board" onClick={() => setChecking(true)} />
          <ModeItem icon={Lightbulb} label="Show tips" onClick={() => setTips(true)} />
          <ModeItem icon={CircleHelp} label="Help" onClick={() => setHelp(true)} />
          <ModeItem icon={Keyboard} label="Keyboard shortcuts" keys={keyOf('shortcuts')} onClick={() => setDialog('keys')} />
          {mode !== 'all' && <>
            <hr />
            <Item icon={LayoutGrid} label="Show everything" onClick={() => setMode('all')} />
          </>}
          </ModeContext.Provider>
        </Menu>
      )}
      {zoomMenu && (
        <Menu at={zoomMenu} onClose={() => setZoomMenu(null)}>
          {[0.5, 1, 2, 4].map((z) => <Item key={z} label={`${z * 100}%`} onClick={() => zoomTo(z)} />)}
          <hr />
          <Item label="Zoom to fit" keys={keyOf('fit')} onClick={() => fitAll()} />
          <Item label="Zoom to selection" keys={keyOf('fitSelection')} disabled={!hasSel} onClick={() => fitAll(true)} />
        </Menu>
      )}
      {context && <ContextMenu at={context} onClose={() => setContext(null)} onCopy={clipboardCopy} onExport={() => setDialog('export')} />}
      <input ref={drawioPick} type="file" hidden aria-label="draw.io file" accept=".drawio,.xml,.excalidraw,.excalidrawlib" onChange={(e) => { const f = e.target.files?.[0]; if (f) void importDrawio(f); e.target.value = ''; }} />
      {smart === 'text' && <TextDiagramDialog onClose={() => setSmart(null)} />}
      {smart === 'colours' && <ColourIdeasDialog onClose={() => setSmart(null)} />}
      <input ref={framePick} type="file" hidden accept="image/gif,video/*" aria-label="GIF or video file" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (!f) return; toast('Reading the frames…'); void importFrames(f).then((r) => { toast(r.total > r.imported ? `Brought in the first ${r.imported} of ${r.total} frames.` : `Brought in ${r.imported} frames as pages.`); fitAll(); }).catch(fail); }} />
      <input ref={dxfPick} type="file" hidden accept=".dxf" aria-label="DXF file" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void addDxf(f, viewCenter()).then(() => fitAll()).catch(fail); }} />
      <input ref={pdfPick} type="file" hidden accept=".pdf,.ai" aria-label="Import a PDF file" onChange={(e) => { void addFiles([...(e.target.files ?? [])], viewCenter()); e.target.value = ''; }} />
      <input ref={svgPick} type="file" hidden accept=".svg" aria-label="Import an SVG as shapes" onChange={async (e) => {
        const file = e.target.files?.[0];
        e.target.value = '';
        try { if (file) insertSvgShapes(await file.text(), viewCenter()); } catch (err) { fail(err); }
      }} />
      <input ref={attachPick} type="file" hidden aria-label="Attach a file" onChange={(e) => { void addFiles([...(e.target.files ?? [])], viewCenter()); e.target.value = ''; }} />
      {playing && <Player onClose={() => setPlaying(false)} />}
      {palette && <CommandPalette commands={commands()} onClose={() => setPalette(false)} />}
      {icons && <Suspense fallback={null}><IconDialog onClose={() => setIcons(false)} /></Suspense>}
      {studio === 'chart' && <ChartDialog onClose={() => setStudio(null)} />}
      {studio === 'brand' && <BrandDialog onClose={() => setStudio(null)} onLogo={(file) => insertImage(file, 'Logo', viewCenter())} />}
      <input ref={psdInput} type="file" accept=".psd" hidden aria-label="PSD file" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void importPsd(f).catch(fail); }} />
      {showActions && <ActionsDialog onClose={() => setShowActions(false)} />}
      {penSetup && <PenDialog onClose={() => setPenSetup(false)} />}
      {showSteps && <StepsDialog onClose={() => setShowSteps(false)} />}
      {customising && <CustomiseDialog ui={ui} onChange={changeUi} tools={arrange(DEFAULT_BAR, ui.bar).flat().map((id) => [id, railItem(id).label])} onStep={(id, by) => changeUi({ ...ui, bar: step(arrange(DEFAULT_BAR, ui.bar), id, by) })} commands={commands().map((c) => c.title)} layout={{ dock, inspector }} onClose={() => setCustomising(false)} />}
      {help && <HelpDialog onClose={() => setHelp(false)} />}
      {extra === 'make' && <MakeDialog onClose={() => setExtra(null)} />}
      {extra === 'find' && <FindDialog onClose={() => setExtra(null)} />}
      {extra === 'code' && <CodeDialog onClose={() => setExtra(null)} />}
      {extra === 'map' && <MapDialog onClose={() => setExtra(null)} />}
      {extra === 'solid' && <SolidDialog onClose={() => setExtra(null)} />}
      {extra === 'figure' && <FigureDialog onClose={() => setExtra(null)} />}
      {extra === 'warp' && <WarpTextDialog onClose={() => setExtra(null)} />}
      {extra === 'mesh' && <MeshDialog onClose={() => setExtra(null)} />}
      {extra === 'motion' && <MotionDialog onClose={() => setExtra(null)} />}
      {reference && <ReferenceWindow onClose={() => setReference(false)} />}
      <input ref={shapePick} type="file" hidden accept=".json,application/json" aria-label="Shape library file" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void importShapes(f); }} />
      {scanning && <ScanDialog onClose={() => setScanning(false)} onDone={(picture) => insertImage(picture, 'Scan', viewCenter())} />}
      {checking && <BoardCheck onClose={() => setChecking(false)} />}
      {sharing && <ShareDialog onClose={() => setSharing(false)} />}
      {dialog === 'export' && <ExportDialog onClose={() => setDialog(null)} />}
      {printing && <PrintDialog onClose={() => setPrinting(false)} />}
      {dialog === 'history' && <HistoryDialog onClose={() => setDialog(null)} flush={flush} />}
      {dialog === 'keys' && <ShortcutsDialog onClose={() => setDialog(null)} />}
    </div>
  );
}

/** Selecting, resizing, turning, typing and the context menu without a pointer. */
function keyboardAccess(e: KeyboardEvent, run: (fn: () => void) => void): boolean {
  const s = useEditor.getState();
  const target = e.target as HTMLElement;
  const onCanvas = target.id === 'canvas';
  const only = s.selection.length === 1 ? s.page().objects[s.selection[0]] : undefined;
  const movable = s.selection.filter((i) => !s.page().objects[i]?.locked);
  const mind = !!only && isMind(only);
  const step = e.code === 'Period' ? 1 : e.code === 'Comma' ? -1 : 0;
  if (e.altKey && step && movable.length) {
    const by = step * (e.shiftKey ? 15 : 1);
    run(() => s.commit((p) => cmd.patch(p, movable, (o) => ({ rotation: (((o.rotation + by) % 360) + 360) % 360 }))));
    return true;
  }
  if (e.altKey && e.key.startsWith('Arrow') && movable.length) {
    const by = e.shiftKey ? 10 : 1;
    const dw = e.key === 'ArrowRight' ? by : e.key === 'ArrowLeft' ? -by : 0;
    const dh = e.key === 'ArrowDown' ? by : e.key === 'ArrowUp' ? -by : 0;
    run(() => s.commit((p) => cmd.patch(p, movable.filter((i) => !p.objects[i].conn && p.objects[i].type !== 'group'), (o) => ({ width: Math.max(1, o.width + dw), height: Math.max(1, o.height + dh) }))));
    return true;
  }
  const walk = !e.altKey && !e.shiftKey && step ? step : onCanvas && e.key === 'Tab' && !mind ? (e.shiftKey ? -1 : 1) : 0;
  if (walk) {
    const next = nextObject(s.page(), only?.id ?? null, walk as 1 | -1);
    if (next) run(() => { s.setTool('select'); s.select([next]); });
    return true;
  }
  if (e.key === 'Enter' && onCanvas && only && !mind) {
    run(() => editObject(only));
    return true;
  }
  if (e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10')) {
    run(() => target.id === 'canvas' || target === document.body ? document.querySelector('.canvas-host')!.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, clientX: innerWidth / 2, clientY: innerHeight / 2 })) : undefined);
    return true;
  }
  return false;
}

/** The drawing in words, for screen readers, which cannot see inside the canvas. */
function Contents() {
  const page = useEditor((s) => s.page());
  const shown = page.order.filter((id) => page.objects[id]?.visible);
  return (
    <section className="sr-only" aria-label="Drawing contents">
      <p>{shown.length ? `${shown.length} ${shown.length === 1 ? 'object' : 'objects'} on this page, from back to front.` : 'This page is empty.'}</p>
      <ul>{shown.slice(0, 500).map((id) => <li key={id}>{describeSelection(page, [id])}</li>)}</ul>
    </section>
  );
}

/** Says selection changes and moves out loud. */
function Announcer() {
  const text = useEditor((s) => describeSelection(s.page(), s.selection));
  return <div className="sr-only announcer" aria-live="polite">{text}</div>;
}

const REACTIONS = [['👍', 'thumbs up'], ['❤️', 'heart'], ['🎉', 'celebrate'], ['❓', 'question'], ['✅', 'done']] as const;

/** Lines and paths whose ends nearly meet become one object with shared points. */
function joinSelection() {
  const s = useEditor.getState(), page = s.page();
  const chosen = s.selection.map((id) => page.objects[id]).filter((o) => o && ['line', 'arrow', 'path', 'vector'].includes(o.type));
  const made = joinNetwork(chosen, 10 / s.view.zoom);
  if (!made) return toast('Select two or more lines or paths first.');
  s.commit((p) => cmd.addObj(cmd.remove(p, chosen.map((o) => o.id)), made));
  s.select([made.id]);
  toast('Joined. Double-click it, then drag a shared point.');
}

const restoreSelected = () => { const s = useEditor.getState(); s.commit((p) => cmd.patch(p, s.selection, () => ({ cuts: undefined }))); };
const flipSelection = (axis: 'x' | 'y') => { const s = useEditor.getState(); s.commit((p) => flipObjects(p, s.selection, axis)); };
function selectSame(what: 'colour' | 'type') {
  const s = useEditor.getState();
  s.setTool('select');
  s.select(sameAs(s.page(), s.selection[0], what));
}
/** Sticks a small mark on the top corner of each selected object. */
function react(mark: string) {
  const s = useEditor.getState();
  const made = s.selection.map((id) => s.page().objects[id]).filter(Boolean)
    .map((o) => createObj('text', { name: 'Reaction', x: o.x + o.width - 16, y: o.y - 18, width: 40, height: 34, text: textStyle({ content: mark, size: 24 }) }));
  s.commit((p) => made.reduce((page, o) => cmd.addObj(page, o), p));
}

function ContextMenu({ at, onClose, onCopy, onExport }: { at: Point; onClose: () => void; onCopy: () => void; onExport: () => void }) {
  const selection = useEditor((s) => s.selection);
  const page = useEditor((s) => s.page());
  const first = page.objects[selection[0]];
  return (
    <Menu at={at} onClose={onClose}>
      {first ? (
        <>
          <Item icon={Scissors} label="Cut" keys={`${mod}X`} onClick={() => { onCopy(); deleteSelection(); }} />
          <Item icon={Copy} label="Copy" keys={`${mod}C`} onClick={onCopy} />
          <Item icon={CopyPlus} label="Duplicate" keys={keyOf('duplicate')} onClick={duplicateSelection} />
          <Item icon={Trash2} label="Delete" keys={keyOf('delete')} onClick={deleteSelection} />
          <Item icon={FlipHorizontal2} label="Flip sideways" onClick={() => flipSelection('x')} />
          <Item icon={FlipVertical2} label="Flip upside down" onClick={() => flipSelection('y')} />
          <Item icon={Palette} label="Select same colour" onClick={() => selectSame('colour')} />
          <Item icon={Shapes} label="Select same type" onClick={() => selectSame('type')} />
          <div className="react-row" role="group" aria-label="Add a reaction">
            {REACTIONS.map(([mark, name]) => <button key={name} type="button" role="menuitem" aria-label={`React: ${name}`} title={name} onClick={() => react(mark)}>{mark}</button>)}
          </div>
          <Item icon={Scissors} label="Cut out part" onClick={() => useEditor.getState().setTool('cutter')} />
          {useEditor.getState().selection.some((id) => useEditor.getState().page().objects[id]?.cuts) && <Item icon={History} label="Restore erased parts" onClick={restoreSelected} />}
          <Item icon={Paintbrush} label="Copy style" keys={keyOf('copyStyle')} onClick={copyStyle} />
          <Item icon={PaintRoller} label="Paste style" keys={keyOf('pasteStyle')} disabled={!hasCopiedStyle()} onClick={applyCopiedStyle} />
          <hr />
          <Item icon={BringToFront} label="Bring to front" keys={keyOf('front')} onClick={() => orderSelection('front')} />
          <Item icon={ArrowUp} label="Bring forward" keys={keyOf('forward')} onClick={() => orderSelection('forward')} />
          <Item icon={ArrowDown} label="Send backward" keys={keyOf('backward')} onClick={() => orderSelection('backward')} />
          <Item icon={SendToBack} label="Send to back" keys={keyOf('back')} onClick={() => orderSelection('back')} />
          <hr />
          <Item icon={Group} label="Group" keys={keyOf('group')} disabled={selection.length < 2} onClick={groupSelection} />
          <Item icon={Ungroup} label="Ungroup" keys={keyOf('ungroup')} disabled={first.type !== 'group'} onClick={ungroupSelection} />
          <Item icon={Lock} label={first.locked ? 'Unlock' : 'Lock'} onClick={() => toggleFlag('locked')} />
          <Item icon={EyeOff} label={first.visible ? 'Hide' : 'Show'} onClick={() => toggleFlag('visible')} />
          <hr />
          <Item icon={Download} label="Export selection" onClick={onExport} />
        </>
      ) : (
        <>
          <Item icon={ClipboardPaste} label="Paste here" disabled={!internalClip} onClick={() => {
            if (!internalClip) return;
            const s = useEditor.getState();
            const host = document.querySelector('.canvas-host')!.getBoundingClientRect();
            const objs = internalClip.objects;
            const b = selectionBounds({ ...s.page(), objects: Object.fromEntries(objs.map((o) => [o.id, o])) }, internalClip.roots)!;
            pasteClip(internalClip, s.view.x + (at.x - host.left) / s.view.zoom - b.x, s.view.y + (at.y - host.top) / s.view.zoom - b.y);
          }} />
          <Item label="Zoom to fit" keys={keyOf('fit')} onClick={() => fitAll()} />
          <Item label="Zoom to 100%" keys={keyOf('actual')} onClick={() => zoomTo(1)} />
        </>
      )}
    </Menu>
  );
}

function ExportDialog({ onClose }: { onClose: () => void }) {
  const doc = useEditor((s) => s.doc);
  const page = useEditor((s) => s.page());
  const selection = useEditor((s) => s.selection);
  const frames = page.order.filter((i) => page.objects[i].type === 'frame');
  const [format, setFormat] = useState<Format>('png');
  const [scope, setScope] = useState<Scope | 'all-pages' | 'all-frames'>(selection.length ? 'selection' : 'page');
  const [scale, setScale] = useState(2);
  const [transparent, setTransparent] = useState(false);
  const [paper, setPaper] = useState<Paper | ''>('');
  const [busy, setBusy] = useState(false);
  const [deck, setDeck] = useState<'' | 'pptx' | 'gif'>('');
  const [seconds, setSeconds] = useState(2);
  const multi = scope === 'all-pages' || scope === 'all-frames';
  const size = multi ? null : target(page, scope as Scope, selection);

  const run = async () => {
    setBusy(true);
    try {
      let blob: Blob;
      if (deck) {
        download(deck === 'pptx' ? await exportPptx(page) : await exportGif(page, seconds), `${doc.name}.${deck}`);
        return onClose();
      }
      if (multi) {
        const list = pdfTargets(doc, scope === 'all-pages' ? 'pages' : 'frames', page);
        if (!list.length) throw new Error('There is nothing to export yet.');
        blob = await exportPdf(list, scale, transparent, paper || undefined);
      } else {
        if (!size) throw new Error('There is nothing to export yet. Draw something first.');
        blob = await exportImage(size, { format, scale, transparent, paper: paper || undefined });
      }
      download(blob, `${doc.name}.${format === 'jpeg' ? 'jpg' : format}`);
      onClose();
    } catch (e) { fail(e); } finally { setBusy(false); }
  };

  return (
    <Dialog title="Export" onClose={onClose}>
      <label className="field">
        <span>Format</span>
        <select value={deck || format} onChange={(e) => {
          if (e.target.value === 'pptx' || e.target.value === 'gif') return setDeck(e.target.value);
          setDeck('');
          const f = e.target.value as Format;
          setFormat(f);
          if (f !== 'pdf' && multi) setScope('page');
        }}>
          <option value="png">PNG</option><option value="jpeg">JPEG</option><option value="webp">WebP</option>
          <option value="svg">SVG</option><option value="pdf">PDF</option>
          <option value="pptx">PowerPoint (frames as slides)</option><option value="gif">Animated GIF (frames in turn)</option>
        </select>
      </label>
      {deck ? (
        <>
          {deck === 'gif' && <label className="field"><span>Seconds per frame</span><select value={seconds} onChange={(e) => setSeconds(Number(e.target.value))}>{[0.5, 1, 2, 3, 5].map((v) => <option key={v} value={v}>{v}</option>)}</select></label>}
          <p className="hint">{deck === 'pptx' ? 'Each frame becomes a picture slide, with its speaker notes.' : 'Each frame is shown in turn, on a loop.'}</p>
        </>
      ) : (<>
      <label className="field">
        <span>Area</span>
        <select value={scope} onChange={(e) => setScope(e.target.value as typeof scope)}>
          <option value="page">Current page</option>
          <option value="selection" disabled={!selection.length}>Selection</option>
          {frames.map((f) => <option key={f} value={`frame:${f}`}>Frame: {page.objects[f].name}</option>)}
          {format === 'pdf' && <option value="all-pages">All pages</option>}
          {format === 'pdf' && frames.length > 0 && <option value="all-frames">Every frame, one per PDF page</option>}
        </select>
      </label>
      {format !== 'svg' && (
        <label className="field">
          <span>Resolution</span>
          <select value={scale} onChange={(e) => setScale(Number(e.target.value))}>
            {[0.5, 1, 2, 3, 4].map((v) => <option key={v} value={v}>{v}×</option>)}
          </select>
        </label>
      )}
      {format === 'pdf' && (
        <label className="field">
          <span>Paper</span>
          <select value={paper} onChange={(e) => setPaper(e.target.value as Paper | '')}>
            <option value="">Fit to the drawing</option>
            {Object.keys(PAPERS).map((p) => <option key={p} value={p}>{p === 'a3' || p === 'a4' ? p.toUpperCase() : p[0].toUpperCase() + p.slice(1)}</option>)}
          </select>
        </label>
      )}
      {format !== 'jpeg' && (
        <label className="check"><input type="checkbox" checked={transparent} onChange={(e) => setTransparent(e.target.checked)} />Transparent background</label>
      )}
      {size && <p className="hint">{Math.round(size.box.width * (format === 'svg' ? 1 : scale))} × {Math.round(size.box.height * (format === 'svg' ? 1 : scale))} px</p>}
      {format === 'pdf' && <p className="hint">PDF pages are high-resolution images, so text is not selectable.</p>}
      {format === 'svg' && <p className="hint">Text stays editable in SVG, but the viewer needs the same fonts installed.</p>}
      </>)}
      <button type="button" className="btn primary block" disabled={busy} onClick={run}>{busy ? 'Exporting…' : `Export ${(deck || format).toUpperCase()}`}</button>
    </Dialog>
  );
}

function HistoryDialog({ onClose, flush }: { onClose: () => void; flush: () => Promise<void> }) {
  const id = useEditor((s) => s.doc.id);
  const [list, setList] = useState<VersionRow[] | null>(null);
  useEffect(() => { void listVersions(id).then(setList); }, [id]);
  return (
    <Dialog title="Version history" onClose={onClose}>
      {!list ? <p className="hint">Loading…</p> : !list.length ? (
        <p className="empty">No versions yet. Press {mod}S to keep one. An automatic version is also added every 10 minutes while you edit.</p>
      ) : (
        <ul className="versions">
          {list.map((v) => (
            <li key={v.id}>
              <span>{new Date(v.at).toLocaleString()}<small>{v.label}</small></span>
              <button type="button" className="btn" onClick={async () => {
                await flush();
                // Restoring is a normal edit, so Undo brings the current state back.
                useEditor.getState().commitDoc(() => ({ ...v.doc, updatedAt: Date.now() }));
                useEditor.getState().select([]);
                toast('Version restored. Undo returns to where you were.');
                onClose();
              }}>Restore</button>
            </li>
          ))}
        </ul>
      )}
    </Dialog>
  );
}

/** Keys that stay as they are: they belong to the pointer, the browser's clipboard or moving about. */
const shortcuts = (): [string, string][] => [
  ['Pan', 'Space + drag, middle drag, scroll'], ['Zoom', `${mod}scroll, pinch`], ['Copy / cut / paste', `${mod}C, ${mod}X, ${mod}V`], ['Duplicate by dragging', 'Alt + drag'],
  ['Mind map: child / sibling', 'Tab / Enter'], ['Enter a group, edit text, label a shape', 'Double-click'], ['Pen: finish or close', 'Enter, or click the first point'],
  ['Edit nodes of a path', 'Double-click; Del removes'], ['Nudge', 'Arrows (Shift: 10px)'], ['Keep proportions / straight lines', 'Shift while dragging'], ['Leave a tool or selection', 'Escape'],
];

export function ShortcutsDialog({ onClose }: { onClose: () => void }) {
  const [keys, setKeys] = useState(() => loadKeys(DEFAULT_KEYS));
  const [combos, setCombos] = useState(loadCombos);
  const keepCombos = (next: typeof combos) => { saveCombos(next); setCombos(next); };
  const [waiting, setWaiting] = useState<string | null>(null);
  return (
    <Dialog title="Keyboard shortcuts" onClose={onClose} wide>
      <p className="hint">Press a tool’s key to change it. A key already in use swaps places.</p>
      <dl className="shortcuts">
        {TOOLS.flat().map(([tool, , label]) => (
          <div key={tool}>
            <dt>{label}</dt>
            <dd>
              <button type="button" className={`key-btn${waiting === tool ? ' waiting' : ''}`} aria-label={`Change key for ${label}`}
                onClick={() => setWaiting(tool)} onBlur={() => setWaiting(null)}
                onKeyDown={(e) => {
                  if (waiting !== tool || e.key === 'Tab') return;
                  e.preventDefault();
                  e.stopPropagation();
                  if (e.key !== 'Escape') {
                    const next = assignKey(keys, tool, e.key);
                    setKeys(next);
                    saveKeys(next);
                  }
                  setWaiting(null);
                }}>
                {waiting === tool ? 'Press a key' : keys[tool]}
              </button>
            </dd>
          </div>
        ))}
        {shortcuts().map(([a, b]) => <div key={a + b}><dt>{a}</dt><dd><kbd>{b}</kbd></dd></div>)}
      </dl>
      <h3 className="check-head">Commands</h3>
      <p className="hint">Focus a box and press the new keys. Use Ctrl or ⌘, Alt or Shift, or a key such as [ ] ? F2 or Delete. Plain letters pick tools, and a combination already in use swaps places.</p>
      {COMMAND_KEYS.map(([id, label]) => (
        <label className="field" key={id}>
          <span>{label}</span>
          <input readOnly aria-label={`Shortcut for ${label}`} value={comboFor(combos, id).replace('Ctrl+', mod)}
            onKeyDown={(e) => { const c = comboOf(e.nativeEvent); if (c) { e.preventDefault(); e.stopPropagation(); keepCombos(assignCombo(combos, id, c)); } }} />
        </label>
      ))}
      <button type="button" className="btn" onClick={() => { resetKeys(); setKeys(DEFAULT_KEYS); keepCombos({}); }}>Reset to default keys</button>
    </Dialog>
  );
}
