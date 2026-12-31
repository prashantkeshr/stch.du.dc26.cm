import { run } from '../work/run';
// A picture editor with layers: paint, repair, warp and select. The original stays in undo.
import { useEffect, useRef, useState } from 'react';
import { parseAbr, shrink, stampFromRgba, type Stamp } from '../model/brushes';
import { createObj } from '../model/factory';
import { CurveEditor } from './CurveEditor';
import { BLENDS, NO_ADJUSTMENT, composite, newMask, type Area, type Blend, type Layer } from '../model/layers';
import { combineMask, dab, featherMask, floodFill, gradientFill, invertMask, maskCount, polygonMask, push, smudge, snapToEdge, soften, tilePattern, transformSelection, tune, wandMask, warp, wetColor, quickSelect,
  type Brush, type Mask, type Pixels, type Tip, type Touch, keepAlpha } from '../model/retouch';
import type { Point } from '../model/types';
import * as cmd from '../store/commands';
import { useEditor } from '../store/editor';
import { storeImage } from '../storage/assets';
import { Dialog, fail, toast } from '../ui/controls';
import { loadLayers, saveLayers, toBlob } from './retouchLayers';

const TOOLS = [['paint', 'Paint'], ['erase', 'Erase'], ['clone', 'Clone'], ['heal', 'Heal'], ['history', 'History brush'], ['pattern', 'Pattern stamp'], ['push', 'Push (liquify)'], ['smudge', 'Smudge'], ['blur', 'Blur'], ['dodge', 'Dodge'], ['burn', 'Burn'], ['sponge', 'Sponge'], ['redeye', 'Red eye'], ['bloat', 'Bloat'], ['pinch', 'Pinch'], ['twirl', 'Twirl'], ['fill', 'Fill'], ['gradient', 'Gradient'], ['rect', 'Select box'], ['lasso', 'Select freely'], ['magnet', 'Magnetic lasso'], ['wand', 'Select colour'], ['quick', 'Quick select']] as const;
type Tool = (typeof TOOLS)[number][0];
const STILL = { dx: 0, dy: 0, scale: 1, turn: 0 };
/** key, name, lowest, highest, step, value when untouched */
const ADJUSTERS = [['hue', 'Hue', -180, 180, 1, 0], ['black', 'Black point', 0, 200, 1, 0], ['white', 'White point', 55, 255, 1, 255], ['gamma', 'Gamma', 0.2, 3, 0.05, 1],
  ['shadows', 'Curve: shadows', -100, 100, 1, 0], ['midtones', 'Curve: midtones', -100, 100, 1, 0], ['highlights', 'Curve: highlights', -100, 100, 1, 0]] as const;
/** key, name, what its size slider changes, its limit, what it starts as */
const STYLES = [['stroke', 'Outline', 'width', 40, { color: '#ffffff', width: 6 }], ['shadow', 'Drop shadow', 'blur', 60, { color: '#000000', x: 10, y: 10, blur: 10 }],
  ['glow', 'Glow', 'blur', 60, { color: '#ffd84d', blur: 14 }], ['bevel', 'Bevel', 'size', 30, { size: 6 }]] as const;
const MAX_UNDO = 10;
const BRUSHED = ['paint', 'erase', 'clone', 'heal', 'history', 'pattern'];
const SELECTS = ['rect', 'lasso', 'magnet', 'wand', 'quick'];
const CHANNELS = ['All', 'Red', 'Green', 'Blue', 'Alpha'] as const;
/** key, name */
const LIVE = [['soften', 'Soften'], ['sharpen', 'Sharpen'], ['grain', 'Grain'], ['vignette', 'Vignette'], ['duotone', 'Duotone']] as const;
const isTouch = (t: string): t is Touch => ['dodge', 'burn', 'sponge', 'redeye'].includes(t);
const isWarp = (t: string): t is 'bloat' | 'pinch' | 'twirl' => t === 'bloat' || t === 'pinch' || t === 'twirl';
const rgb = (hex: string): [number, number, number] => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];

interface Preset { name: string; size: number; hardness: number; opacity: number; tip: Tip }
const PRESETS: Preset[] = [
  { name: 'Soft round', size: 40, hardness: 10, opacity: 100, tip: 'round' },
  { name: 'Hard round', size: 16, hardness: 100, opacity: 100, tip: 'round' },
  { name: 'Marker', size: 28, hardness: 90, opacity: 55, tip: 'square' },
  { name: 'Spray can', size: 60, hardness: 20, opacity: 100, tip: 'spray' },
  { name: 'Grain', size: 32, hardness: 60, opacity: 80, tip: 'grain' },
];
const PRESET_KEY = 'dsketch:brushes';
const TIP_KEY = 'dsketch:tips';
interface Named { name: string; stamp: Stamp }
function savedTips(): Named[] {
  try {
    const raw = JSON.parse(localStorage.getItem(TIP_KEY) ?? '[]') as { name: string; w: number; h: number; a: string }[];
    return raw.slice(0, 12).map((t) => ({ name: String(t.name), stamp: { width: t.w, height: t.h, alpha: Uint8Array.from(atob(t.a), (c) => c.charCodeAt(0)) } }))
      .filter((t) => t.stamp.alpha.length === t.stamp.width * t.stamp.height);
  } catch { return []; }
}
/** Tips read from a picture or a Photoshop brush file, made small enough to keep. */
async function readTips(file: File): Promise<Named[]> {
  const name = file.name.replace(/\.\w+$/, '').slice(0, 30);
  if (file.size > 30_000_000) throw new Error('That file is too big for a brush.');
  if (/\.abr$/i.test(file.name)) return parseAbr(new Uint8Array(await file.arrayBuffer())).map((s, i) => ({ name: `${name} ${i + 1}`, stamp: shrink(s, 128) }));
  const bitmap = await createImageBitmap(file);
  const k = Math.min(1, 128 / Math.max(bitmap.width, bitmap.height));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(bitmap.width * k));
  c.height = Math.max(1, Math.round(bitmap.height * k));
  const ctx = c.getContext('2d')!;
  ctx.drawImage(bitmap, 0, 0, c.width, c.height);
  return [{ name, stamp: stampFromRgba(ctx.getImageData(0, 0, c.width, c.height).data, c.width, c.height) }];
}
function savedPresets(): Preset[] {
  try {
    const raw = JSON.parse(localStorage.getItem(PRESET_KEY) ?? '[]');
    return Array.isArray(raw) ? raw.filter((p) => typeof p?.name === 'string' && [p.size, p.hardness, p.opacity].every(Number.isFinite) && ['round', 'square', 'spray', 'grain'].includes(p.tip)).slice(0, 40) : [];
  } catch { return []; }
}

const copy = (p: Pixels): Pixels => ({ data: p.data.slice(), width: p.width, height: p.height });
interface Step { list: Layer[]; buffer?: Pixels; data?: Uint8ClampedArray }

export function Retouch({ id, onClose }: { id: string; onClose: () => void }) {
  const view = useRef<HTMLCanvasElement>(null);
  const over = useRef<HTMLCanvasElement>(null);
  const flat = useRef<ImageData | null>(null);
  const original = useRef<Pixels | null>(null);
  const pattern = useRef<Pixels | null>(null);
  const layers = useRef<Layer[]>([]);
  const undo = useRef<Step[]>([]);
  const mask = useRef<Mask>(null);
  const source = useRef<Point | null>(null);
  const stroke = useRef<{ brush?: Brush; last: Point; start: Point; path: Point[]; before?: Uint8ClampedArray; full?: Pixels; how?: 'add' | 'subtract'; carried?: [number, number, number]; keep?: Uint8ClampedArray } | null>(null);
  const [tool, setTool] = useState<Tool>('paint');
  const [color, setColor] = useState('#d9372b');
  const [color2, setColor2] = useState('#ffffff');
  const [size, setSize] = useState(24);
  const [opacity, setOpacity] = useState(100);
  const [hardness, setHardness] = useState(65);
  const [tip, setTip] = useState<Tip>('round');
  const [presets, setPresets] = useState(savedPresets);
  const [tips, setTips] = useState(savedTips);
  const [picture, setPicture] = useState(-1);
  const [wet, setWet] = useState(0);
  const [scatter, setScatter] = useState(0);
  const addTips = async (file: File) => {
    try {
      const next = [...tips, ...(await readTips(file))].slice(-12);
      setTips(next);
      setPicture(next.length - 1);
      try {
        localStorage.setItem(TIP_KEY, JSON.stringify(next.map((t) => ({ name: t.name, w: t.stamp.width, h: t.stamp.height, a: btoa(Array.from(t.stamp.alpha, (v) => String.fromCharCode(v)).join('')) }))));
      } catch { toast('The new tip works now, but there is no room to keep it for next time.'); }
    } catch (e) { fail(e); }
  };
  const [feather, setFeather] = useState(0);
  const [move2, setMove2] = useState(STILL);
  const [mode, setMode] = useState<'new' | 'add' | 'subtract'>('new');
  const [ready, setReady] = useState(false);
  const [changed, setChanged] = useState(false);
  const [picking, setPicking] = useState(false);
  const [selected, setSelected] = useState(false);
  const [active, setActive] = useState(0);
  const [onMask, setOnMask] = useState(false);
  const [locked, setLocked] = useState(false);
  // While a slow job runs in the background, nothing else may change the picture.
  const [working, setWorking] = useState(false);
  /** 0 shows the picture; 1 to 4 show red, green, blue or see-through strength as grey. */
  const [channel, setChannel] = useState(0);
  const viewing = useRef(0);
  const [, setVersion] = useState(0);

  const current = () => layers.current[Math.min(active, layers.current.length - 1)];
  /** What the tools paint on: the layer's pixels, or its mask. */
  const target = (): Pixels | null => { const l = current(); return (onMask || l.adjust ? l.mask : l.pixels) ?? null; };

  const show = (r?: Area) => {
    const out = flat.current!;
    const keep = stroke.current?.keep, painted = keep && target();
    if (painted) keepAlpha(painted, keep, r);
    // While the pointer is down, layer styles wait; they are drawn when it lifts.
    composite(layers.current, out, r, !!r && !!stroke.current);
    const ctx = view.current!.getContext('2d')!;
    let seen = out;
    if (viewing.current) {
      seen = new ImageData(new Uint8ClampedArray(out.data), out.width, out.height);
      const c = viewing.current - 1, d = seen.data;
      for (let i = 0; i < d.length; i += 4) { d[i] = d[i + 1] = d[i + 2] = d[i + c]; d[i + 3] = 255; }
    }
    if (r) ctx.putImageData(seen, 0, 0, r.x, r.y, r.width, r.height);
    else ctx.putImageData(seen, 0, 0);
  };
  const redraw = () => { setVersion((v) => v + 1); show(); };

  useEffect(() => {
    let live = true;
    (async () => {
      const o = useEditor.getState().page().objects[id];
      if (!o?.assetId) throw new Error('The picture file is missing.');
      const list = await loadLayers(o);
      if (!live) return;
      layers.current = list;
      const first = list.find((l) => l.pixels)!.pixels!;
      for (const c of [view.current!, over.current!]) {
        c.width = first.width;
        c.height = first.height;
      }
      flat.current = new ImageData(first.width, first.height);
      composite(list, flat.current);
      original.current = copy(flat.current);
      setActive(list.length - 1);
      redraw();
      setReady(true);
    })().catch(fail);
    return () => { live = false; };
  }, [id]);

  const select = (next: Mask) => {
    mask.current = next && maskCount(next) ? next : null;
    setSelected(!!mask.current);
    const c = over.current!, ctx = c.getContext('2d')!;
    ctx.clearRect(0, 0, c.width, c.height);
    if (!mask.current) return;
    const tint = ctx.createImageData(c.width, c.height);
    mask.current.forEach((v, i) => { if (v) tint.data.set([192, 22, 74, 90], i * 4); });
    ctx.putImageData(tint, 0, 0);
  };
  /** Keeps what is about to change, so it can be put back. */
  const remember = (buffer: Pixels | null = target()) => {
    undo.current.push({ list: layers.current.map((l) => ({ ...l })), ...(buffer ? { buffer, data: buffer.data.slice() } : {}) });
    if (undo.current.length > MAX_UNDO) undo.current.shift();
    setChanged(true);
  };
  const undoOne = () => {
    const step = undo.current.pop()!;
    step.buffer?.data.set(step.data!);
    layers.current = step.list;
    setActive((a) => Math.min(a, step.list.length - 1));
    setChanged(undo.current.length > 0);
    redraw();
  };
  /** A change to the stack itself. */
  const restack = (next: (list: Layer[]) => Layer[], select?: number) => {
    remember(null);
    layers.current = next(layers.current);
    if (select !== undefined) setActive(select);
    redraw();
  };
  const patchLayer = (p: Partial<Layer>) => { layers.current = layers.current.map((l, i) => (i === active ? { ...l, ...p } : l)); setChanged(true); redraw(); };
  const blank = (): Pixels => ({ data: new Uint8ClampedArray(flat.current!.data.length), width: flat.current!.width, height: flat.current!.height });
  const newLayer = (p: Partial<Layer>): Layer => ({ id: crypto.randomUUID(), name: `Layer ${layers.current.length + 1}`, visible: true, opacity: 1, blend: 'normal', ...p });

  const at = (e: React.PointerEvent): Point => {
    const c = view.current!, r = c.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * c.width, y: ((e.clientY - r.top) / r.height) * c.height };
  };
  /** Brush size is in screen pixels, so it looks the same on any picture. */
  const scale = () => view.current!.width / view.current!.getBoundingClientRect().width;
  const radius = () => (size / 2) * scale();
  const touch = (p: Point) => {
    const s = stroke.current!, buffer = target()!, full = s.full ?? buffer;
    if (wet && s.brush!.mode === 'paint' && !onMask) {
      s.carried = wetColor(full, p.x, p.y, radius(), s.carried ?? rgb(color), rgb(color), wet / 100);
      s.brush = { mode: 'paint', color: s.carried };
    }
    // Scatter throws each touch off the line by up to this share of the brush width.
    const off = () => (Math.random() - 0.5) * (scatter / 100) * radius() * 4;
    const r = dab(full, p.x + (scatter ? off() : 0), p.y + (scatter ? off() : 0), radius(), s.brush!, mask.current, Math.max(0.02, 1 - hardness / 100), tips[picture]?.stamp ?? tip);
    if (s.full) {
      const k = opacity / 100, to = buffer.data, from = s.before!;
      for (let y = r.y; y < r.y + r.height; y++)
        for (let i = (y * full.width + r.x) * 4, end = i + r.width * 4; i < end; i++) to[i] = from[i] + (full.data[i] - from[i]) * k;
    }
    show(r);
  };
  /** Joins a new selection to the old one, or takes it away, when asked to. */
  const choose = (next: Uint8Array, how: 'new' | 'add' | 'subtract') => select(how === 'new' || !mask.current ? (how === 'subtract' ? null : next) : combineMask(mask.current, next, how));
  /** The selected pixels' strength, softened at the edge when feathering is on. */
  const strength = () => featherMask(mask.current!, view.current!.width, view.current!.height, feather);
  const snap = (p: Point) => snapToEdge(flat.current!, p, 10 * scale());
  const copying = tool === 'clone' || tool === 'heal';

  const grow = (p: Point, take: boolean) => {
    const found = quickSelect(flat.current!, p.x, p.y, radius(), null);
    select(mask.current ? combineMask(mask.current, found, take ? 'subtract' : 'add') : take ? null : found);
  };
  /** The shown channel becomes the selection: its light half. */
  const fromChannel = () => {
    const d = flat.current!.data, c = channel - 1;
    select(Uint8Array.from({ length: d.length / 4 }, (_, i) => (d[i * 4 + c] > 127 ? 1 : 0)));
  };

  const fillIn = async () => {
    const b = target()!;
    remember();
    setWorking(true);
    try {
      b.data.set(await run('inpaint', b, mask.current!));
      show();
      select(null);
    } catch (e) { fail(e); }
    setWorking(false);
  };

  const down = (e: React.PointerEvent) => {
    if (!ready || working) return;
    const p = at(e);
    if (copying && (e.altKey || picking || !source.current)) {
      source.current = p;
      setPicking(false);
      return toast('Source set. Now drag where it should go.');
    }
    const how = e.shiftKey ? 'add' : e.altKey ? 'subtract' : mode;
    if (tool === 'wand') return choose(wandMask(flat.current!, p.x, p.y, 12), how);
    if (tool === 'quick') {
      // Alt starts from the selection and takes away; otherwise the brush keeps adding to it.
      e.currentTarget.setPointerCapture(e.pointerId);
      stroke.current = { last: p, start: p, path: [p], how: how === 'subtract' ? 'subtract' : undefined };
      return grow(p, how === 'subtract');
    }
    const buffer = target();
    if (!SELECTS.includes(tool) && !buffer) return toast('Add a mask to paint on an adjustment layer.');
    if (tool === 'pattern' && !pattern.current) return toast('Select an area first, then choose Define pattern.');
    e.currentTarget.setPointerCapture(e.pointerId);
    const start = tool === 'magnet' ? snap(p) : p;
    stroke.current = { last: p, start, path: [start], how: how === 'new' ? undefined : how };
    if (SELECTS.includes(tool) || tool === 'gradient') return;
    remember();
    if (locked && !onMask) stroke.current.keep = buffer!.data.slice();
    if (tool === 'push' || tool === 'smudge') return;
    if (tool === 'fill') { floodFill(buffer!, p.x, p.y, rgb(color), 12, mask.current); return show(); }
    if (isWarp(tool)) return show(warp(buffer!, p.x, p.y, radius(), tool));
    if (tool === 'blur') return show(soften(buffer!, p.x, p.y, radius()));
    if (isTouch(tool)) return show(tune(buffer!, p.x, p.y, radius(), tool, mask.current));
    if (opacity < 100) {
      stroke.current.before = buffer!.data.slice();
      stroke.current.full = copy(buffer!);
    }
    stroke.current.brush = tool === 'paint' ? { mode: 'paint', color: onMask ? [255, 255, 255] : rgb(color) }
      : tool === 'erase' ? { mode: 'erase' }
      : tool === 'history' ? { mode: 'clone', from: original.current!, dx: 0, dy: 0 }
      : tool === 'pattern' ? { mode: 'clone', from: tilePattern(pattern.current!, buffer!.width, buffer!.height), dx: 0, dy: 0 }
      : { mode: tool as 'clone' | 'heal', from: copy(buffer!), dx: source.current!.x - p.x, dy: source.current!.y - p.y };
    touch(p);
  };

  const move = (e: React.PointerEvent) => {
    const s = stroke.current;
    if (!s) return;
    const p = at(e);
    if (tool === 'quick') {
      if (Math.hypot(p.x - s.last.x, p.y - s.last.y) < radius() / 2) return;
      s.last = p;
      return grow(p, s.how === 'subtract');
    }
    if (tool === 'rect' || tool === 'lasso' || tool === 'magnet' || tool === 'gradient') {
      s.path.push(tool === 'magnet' ? snap(p) : p);
      const ctx = over.current!.getContext('2d')!;
      ctx.clearRect(0, 0, over.current!.width, over.current!.height);
      ctx.strokeStyle = '#c0164a';
      ctx.lineWidth = scale();
      if (tool === 'rect') ctx.strokeRect(s.start.x, s.start.y, p.x - s.start.x, p.y - s.start.y);
      else if (tool === 'gradient') { ctx.beginPath(); ctx.moveTo(s.start.x, s.start.y); ctx.lineTo(p.x, p.y); ctx.stroke(); }
      else { ctx.beginPath(); s.path.forEach((q, i) => (i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y))); ctx.stroke(); }
      return;
    }
    const buffer = target()!;
    if (tool === 'fill') return;
    if (tool === 'blur') return show(soften(buffer, p.x, p.y, radius()));
    if (isWarp(tool) || isTouch(tool)) {
      // Spaced out, so holding still does not burn a hole.
      if (Math.hypot(p.x - s.last.x, p.y - s.last.y) < radius() / 3) return;
      s.last = p;
      return show(isWarp(tool) ? warp(buffer, p.x, p.y, radius(), tool) : tune(buffer, p.x, p.y, radius(), tool, mask.current));
    }
    if (tool === 'push' || tool === 'smudge') {
      if (Math.hypot(p.x - s.last.x, p.y - s.last.y) < 1) return;
      show((tool === 'push' ? push : smudge)(buffer, p.x, p.y, radius(), p.x - s.last.x, p.y - s.last.y));
      s.last = p;
      return;
    }
    // Fill the gap since the last event so fast strokes stay continuous.
    const gap = Math.max(1, radius() / 4), length = Math.hypot(p.x - s.last.x, p.y - s.last.y);
    for (let d = gap; d <= length; d += gap) touch({ x: s.last.x + ((p.x - s.last.x) * d) / length, y: s.last.y + ((p.y - s.last.y) * d) / length });
    if (length >= gap) s.last = p;
  };

  const up = (e: React.PointerEvent) => {
    const s = stroke.current;
    stroke.current = null;
    if (!s || tool === 'quick') return;
    if (!SELECTS.includes(tool) && tool !== 'gradient') return show();
    const p = at(e), { width, height } = view.current!;
    if (tool === 'gradient') {
      remember();
      const before = locked && !onMask ? target()!.data.slice() : null;
      gradientFill(target()!, s.start, p, rgb(color), rgb(color2), mask.current);
      if (before) keepAlpha(target()!, before);
      show();
      return select(mask.current);
    }
    const shape = tool === 'rect' ? [s.start, { x: p.x, y: s.start.y }, p, { x: s.start.x, y: p.y }] : s.path;
    choose(polygonMask(shape, width, height), s.how ?? 'new');
  };

  const bounds = () => {
    const { width } = view.current!;
    let x0 = width, y0 = Infinity, x1 = 0, y1 = 0;
    mask.current!.forEach((v, i) => {
      if (!v) return;
      const x = i % width, y = (i / width) | 0;
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    });
    return { x: x0, y: y0, width: x1 - x0 + 1, height: y1 - y0 + 1 };
  };
  const cutOut = (): Pixels => {
    const b = bounds(), from = flat.current!, soft = strength();
    const out = { data: new Uint8ClampedArray(b.width * b.height * 4), width: b.width, height: b.height };
    for (let y = 0; y < b.height; y++)
      for (let x = 0; x < b.width; x++) {
        const i = (b.y + y) * from.width + b.x + x, to = (y * b.width + x) * 4;
        out.data.set(from.data.subarray(i * 4, i * 4 + 4), to);
        out.data[to + 3] *= soft[i];
      }
    return out;
  };
  const definePattern = () => { pattern.current = cutOut(); select(null); setTool('pattern'); toast('Pattern set. Paint to stamp it.'); };

  /** The selected pixels as a picture of their own, placed beside the original. */
  const lift = async () => {
    const cut = cutOut();
    const meta = await storeImage(await toBlob(cut), 'Selection');
    const o = useEditor.getState().page().objects[id];
    const k = o.width / view.current!.width;
    const store = useEditor.getState();
    store.commitDoc((d) => ({ ...d, assets: { ...d.assets, [meta.id]: meta } }));
    store.commit((page) => cmd.addObj(page, createObj('image', { x: o.x + o.width + 20, y: o.y, width: Math.round(cut.width * k), height: Math.round(cut.height * k), assetId: meta.id })));
    toast('Copied the selection to a new picture.');
  };

  const apply = async () => {
    await saveLayers(id, layers.current, view.current!.width, view.current!.height);
    onClose();
  };

  const usePreset = (p: Preset) => { setPicture(-1); setSize(p.size); setHardness(p.hardness); setOpacity(p.opacity); setTip(p.tip); };
  const keepPreset = () => {
    const next = [...presets, { name: `My brush ${presets.length + 1}`, size, hardness, opacity, tip }];
    localStorage.setItem(PRESET_KEY, JSON.stringify(next));
    setPresets(next);
  };
  const layer = layers.current.length ? current() : null;
  /** Puts the chosen layer in a folder, beside the others already there. */
  const file = (name: string) => {
    const folder = name.trim().slice(0, 40) || undefined, mine = layer!;
    if (folder === mine.folder) return;
    const rest = layers.current.filter((l) => l.id !== mine.id);
    const mate = folder ? rest.map((l) => l.folder).lastIndexOf(folder) : -1;
    const to = mate >= 0 ? mate + 1 : Math.min(active, rest.length);
    restack(() => [...rest.slice(0, to), { ...mine, folder, folderOff: mate >= 0 ? rest[mate].folderOff : false, folderOpacity: rest[mate]?.folderOpacity, folderBlend: rest[mate]?.folderBlend }, ...rest.slice(to)], to);
  };
  const patchFolder = (p: Partial<Layer>) => { layers.current = layers.current.map((l) => (l.folder === layer!.folder ? { ...l, ...p } : l)); setChanged(true); redraw(); };
  const slider = (label: string, value: number, min: number, max: number, set: (v: number) => void) => (
    <label>{label} <input type="range" aria-label={label} min={min} max={max} value={value} onChange={(e) => set(Number(e.target.value))} /></label>
  );

  return (
    <Dialog title="Retouch picture" onClose={onClose}>
      <div className="retouch" inert={working}>
        <div className="retouch-tools" role="toolbar" aria-label="Retouch tools">
          {TOOLS.map(([key, name]) => (
            <button key={key} type="button" className={`btn${tool === key ? ' on' : ''}`} aria-pressed={tool === key} onClick={() => setTool(key)}>{name}</button>
          ))}
        </div>
        <div className="retouch-tools">
          {['paint', 'fill', 'gradient'].includes(tool) && <input type="color" aria-label="Paint colour" value={color} onChange={(e) => setColor(e.target.value)} />}
          {tool === 'gradient' && <input type="color" aria-label="Second colour" value={color2} onChange={(e) => setColor2(e.target.value)} />}
          {BRUSHED.includes(tool) && (
            <>
              <select aria-label="Brush preset" value="" onChange={(e) => usePreset([...PRESETS, ...presets][Number(e.target.value)])}>
                <option value="" disabled>Brush preset</option>
                {[...PRESETS, ...presets].map((p, i) => <option key={p.name} value={i}>{p.name}</option>)}
              </select>
              <select aria-label="Brush tip" value={picture >= 0 ? `p${picture}` : tip} onChange={(e) => { const v = e.target.value; if (v.startsWith('p')) setPicture(Number(v.slice(1))); else { setPicture(-1); setTip(v as Tip); } }}>
                <option value="round">Round tip</option><option value="square">Square tip</option><option value="spray">Spray tip</option><option value="grain">Grain tip</option>
                {tips.map((t, i) => <option key={i} value={`p${i}`}>{t.name}</option>)}
              </select>
              {slider('Strength', opacity, 5, 100, setOpacity)}
              {slider('Hardness', hardness, 0, 100, setHardness)}
              <details className="aids more-brush">
                <summary className="btn">More brush options{wet || scatter ? ' •' : ''}</summary>
                <div>
              <button type="button" className="btn" onClick={keepPreset}>Save brush</button>
              <label className="btn">Import tip<input type="file" className="sr-only" aria-label="Import brush tip" accept=".abr,image/*" onChange={(e) => { const f = e.target.files?.[0]; if (f) void addTips(f); e.target.value = ''; }} /></label>
              {slider('Scatter', scatter, 0, 100, setScatter)}
              {tool === 'paint' && slider('Wetness', wet, 0, 100, setWet)}
                </div>
              </details>
            </>
          )}
          {!SELECTS.includes(tool) && tool !== 'fill' && tool !== 'gradient' && slider('Brush size', size, 4, 120, setSize)}
          {SELECTS.includes(tool) && (
            <select aria-label="Selection mode" value={mode} onChange={(e) => setMode(e.target.value as 'new')}>
              <option value="new">New selection</option><option value="add">Add to selection</option><option value="subtract">Take from selection</option>
            </select>
          )}
          {!SELECTS.includes(tool) && <label className="check"><input type="checkbox" checked={locked} onChange={(e) => setLocked(e.target.checked)} />Lock transparent pixels</label>}
          {copying && <button type="button" className={`btn${picking ? ' on' : ''}`} onClick={() => setPicking(!picking)}>Pick source</button>}
        </div>
        <div className="retouch-body">
          <div className="retouch-stage">
            <div className="wrap">
              <canvas ref={view} aria-label="Picture" onPointerDown={down} onPointerMove={move} onPointerUp={up} />
              <canvas ref={over} aria-hidden />
            </div>
          </div>
          <div className="retouch-layers">
            <h3>Layers</h3>
            <ul>
              {layers.current.map((l, i) => (
                <li key={l.id}>
                  {l.folder && l.folder !== layers.current[i + 1]?.folder && <label className="folder"><input type="checkbox" aria-label={`Show folder ${l.folder}`} checked={!l.folderOff} onChange={(e) => { layers.current = layers.current.map((x) => (x.folder === l.folder ? { ...x, folderOff: !e.target.checked } : x)); setChanged(true); redraw(); }} />Folder: {l.folder}</label>}
                  <input type="checkbox" aria-label={`Show ${l.name}`} checked={l.visible} onChange={(e) => { layers.current = layers.current.map((x, j) => (j === i ? { ...x, visible: e.target.checked } : x)); setChanged(true); redraw(); }} />
                  <button type="button" className={`btn${i === active ? ' on' : ''}`} aria-pressed={i === active} onClick={() => { setActive(i); setOnMask(false); }}>{l.name}{l.mask ? ' (masked)' : ''}</button>
                </li>
              )).reverse()}
            </ul>
            <div className="btn-row">
              <button type="button" className="btn" onClick={() => restack((list) => [...list, newLayer({ pixels: blank() })], layers.current.length)}>Add layer</button>
              <button type="button" className="btn" onClick={() => restack((list) => [...list, newLayer({ name: 'Adjustment', adjust: { ...NO_ADJUSTMENT } })], layers.current.length)}>Add adjustment</button>
            </div>
            <label>Show channel <select aria-label="Show channel" value={channel} onChange={(e) => { viewing.current = Number(e.target.value); setChannel(viewing.current); show(); }}>{CHANNELS.map((n, i) => <option key={n} value={i}>{n}</option>)}</select></label>
            {channel > 0 && <button type="button" className="btn" onClick={fromChannel}>Select from this channel</button>}
            {layer && (
              <>
                <label>Folder <input key={layer.id} aria-label="Folder name" placeholder="none" defaultValue={layer.folder ?? ''} onBlur={(e) => file(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} /></label>
                {layer.folder && (
                  <>
                    <label>Folder opacity <input type="range" aria-label="Folder opacity" min={0} max={100} value={Math.round((layer.folderOpacity ?? 1) * 100)} onChange={(e) => patchFolder({ folderOpacity: Number(e.target.value) / 100 })} /></label>
                    <label>Folder blend <select aria-label="Folder blend" value={layer.folderBlend ?? 'normal'} onChange={(e) => patchFolder({ folderBlend: e.target.value as Blend })}>
                      {BLENDS.map((b) => <option key={b} value={b}>{b[0].toUpperCase() + b.slice(1).replace('-', ' ')}</option>)}
                    </select></label>
                  </>
                )}
                <label>Opacity <input type="range" aria-label="Layer opacity" min={0} max={100} value={Math.round(layer.opacity * 100)} onChange={(e) => patchLayer({ opacity: Number(e.target.value) / 100 })} /></label>
                {!layer.adjust && (
                  <select aria-label="Blend" value={layer.blend} onChange={(e) => patchLayer({ blend: e.target.value as Blend })}>
                    {BLENDS.map((b) => <option key={b} value={b}>{b[0].toUpperCase() + b.slice(1).replace('-', ' ')}</option>)}
                  </select>
                )}
                {layer.adjust && (['brightness', 'contrast', 'saturation'] as const).map((k) => (
                  <label key={k}>{k[0].toUpperCase() + k.slice(1)} <input type="range" aria-label={k[0].toUpperCase() + k.slice(1)} min={-100} max={100} value={layer.adjust![k]} onChange={(e) => patchLayer({ adjust: { ...layer.adjust!, [k]: Number(e.target.value) } })} /></label>
                ))}
                {layer.adjust && ADJUSTERS.map(([k, label, min, max, step, rest]) => (
                  <label key={k}>{label} <input type="range" aria-label={label} min={min} max={max} step={step} value={layer.adjust![k] ?? rest} onChange={(e) => patchLayer({ adjust: { ...layer.adjust!, [k]: Number(e.target.value) } })} /></label>
                ))}
                {layer.adjust && (
                  <details>
                    <summary>Curve</summary>
                    <CurveEditor single curves={{ rgb: layer.adjust.curve ?? [] }} onChange={(c) => patchLayer({ adjust: { ...layer.adjust!, curve: c.rgb?.length ? c.rgb : undefined } })} />
                  </details>
                )}
                {!layer.adjust && (
                  <details>
                    <summary>Live filters</summary>
                    {LIVE.map(([k, label]) => (
                      <label key={k}>{label} <input type="range" aria-label={label} min={0} max={100} value={layer.filters?.[k] ?? 0} onChange={(e) => {
                        const next = { ...layer.filters, [k]: Number(e.target.value) };
                        patchLayer({ filters: LIVE.some(([key]) => next[key]) ? next : undefined });
                      }} /></label>
                    ))}
                  </details>
                )}
                {!layer.adjust && (
                  <details>
                    <summary>Layer styles</summary>
                    {STYLES.map(([k, label, amount, max, made]) => {
                      const on = layer.style?.[k] as Record<string, number | string> | undefined;
                      const set = (value: object | undefined) => patchLayer({ style: { ...layer.style, [k]: value } });
                      return (
                        <div key={k} className="btn-row">
                          <label className="check"><input type="checkbox" checked={!!on} onChange={(e) => set(e.target.checked ? made : undefined)} />{label}</label>
                          {on && 'color' in on && <input type="color" aria-label={`${label} colour`} value={String(on.color)} onChange={(e) => set({ ...on, color: e.target.value })} />}
                          {on && <input type="range" aria-label={`${label} size`} min={1} max={max} value={Number(on[amount])} onChange={(e) => set({ ...on, [amount]: Number(e.target.value), ...(k === 'shadow' ? { x: Number(e.target.value), y: Number(e.target.value) } : {}) })} />}
                        </div>
                      );
                    })}
                  </details>
                )}
                {layer.adjust && <label><input type="checkbox" checked={layer.adjust.invert} onChange={(e) => patchLayer({ adjust: { ...layer.adjust!, invert: e.target.checked } })} />Invert colours</label>}
                <div className="btn-row">
                  {layer.mask
                    ? <><button type="button" className={`btn${onMask ? ' on' : ''}`} aria-pressed={onMask} onClick={() => setOnMask(!onMask)}>Paint on mask</button>
                        <button type="button" className="btn" onClick={() => { restack((list) => list.map((l, i) => (i === active ? { ...l, mask: undefined } : l))); setOnMask(false); }}>Remove mask</button></>
                    : <button type="button" className="btn" onClick={() => {
                        const made = newMask(flat.current!.width, flat.current!.height);
                        if (mask.current) mask.current.forEach((v, i) => { made.data[i * 4 + 3] = v ? 255 : 0; });
                        restack((list) => list.map((l, i) => (i === active ? { ...l, mask: made } : l)));
                        setOnMask(true);
                        select(null);
                      }}>Add mask</button>}
                </div>
                <div className="btn-row">
                  <button type="button" className="btn" disabled={active >= layers.current.length - 1} onClick={() => restack((list) => { const n = [...list]; [n[active], n[active + 1]] = [n[active + 1], n[active]]; return n; }, active + 1)}>Raise</button>
                  <button type="button" className="btn" disabled={active === 0} onClick={() => restack((list) => { const n = [...list]; [n[active], n[active - 1]] = [n[active - 1], n[active]]; return n; }, active - 1)}>Lower</button>
                  <button type="button" className="btn" disabled={layers.current.filter((l) => l.pixels).length < 2 && !!layer.pixels} onClick={() => restack((list) => list.filter((_, i) => i !== active), Math.max(0, active - 1))}>Delete layer</button>
                </div>
              </>
            )}
          </div>
        </div>
        <p className="hint">{onMask ? 'Erase hides this layer; paint brings it back.' : copying ? 'Click the spot to copy from (or Alt-click any time), then paint over the flaw.' : 'A selection limits where paint and erase work.'}</p>
        <div className="retouch-tools">
          <button type="button" className="btn" disabled={!undo.current.length} onClick={undoOne}>Undo</button>
          {selected && (
            <>
              <button type="button" className="btn" disabled={!target()} onClick={() => { const b = target()!; remember(); strength().forEach((v, i) => { b.data[i * 4 + 3] *= 1 - v; }); show(); }}>Delete selected</button>
              <button type="button" className="btn" disabled={!target() || onMask} onClick={() => void fillIn()}>{working ? 'Filling in…' : 'Remove and fill in'}</button>
              <button type="button" className="btn" onClick={() => select(invertMask(mask.current!))}>Invert selection</button>
              <details className="aids up">
                <summary className="btn">Move or resize</summary>
                <div>
              {slider('Move right', move2.dx, -flat.current!.width, flat.current!.width, (dx) => setMove2({ ...move2, dx }))}
              {slider('Move down', move2.dy, -flat.current!.height, flat.current!.height, (dy) => setMove2({ ...move2, dy }))}
              {slider('Size %', Math.round(move2.scale * 100), 10, 400, (v) => setMove2({ ...move2, scale: v / 100 }))}
              {slider('Turn', move2.turn, -180, 180, (turn) => setMove2({ ...move2, turn }))}
              <button type="button" className="btn" disabled={!target() || onMask || (!move2.dx && !move2.dy && move2.scale === 1 && !move2.turn)} onClick={() => {
                const b = target()!;
                remember();
                const made = transformSelection(b, mask.current!, move2);
                b.data.set(made.pixels.data);
                show();
                select(made.mask);
                setMove2(STILL);
              }}>Move selection</button>
                </div>
              </details>
              {slider('Soft edge', feather, 0, 40, setFeather)}
              <button type="button" className="btn" onClick={definePattern}>Define pattern</button>
              <button type="button" className="btn" onClick={() => void lift().catch(fail)}>Copy as new picture</button>
              <button type="button" className="btn" onClick={() => select(null)}>Deselect</button>
            </>
          )}
          <span className="spacer" />
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button type="button" className="btn on" disabled={!changed} onClick={() => void apply().catch(fail)}>Apply</button>
        </div>
      </div>
    </Dialog>
  );
}
