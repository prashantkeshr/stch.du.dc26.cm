import { loadUi } from '../ui/custom';
import { fisheyeLines } from '../model/fisheye';
import { Attachments } from './Attachments';
import { Pins } from './Session';
import { cellBoxes, setCell } from '../model/table';
import { shiftRuns, styleRange } from '../model/runs';
import type { RunStyle } from '../model/types';
import { loadFonts } from '../storage/fonts';
import { SWATCHES } from './Overlays';
import { FontPicker } from './FontPicker';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { center, corners } from '../model/geometry';
import { boundsOf, hitTest } from '../model/tree';
import type { Page, Point } from '../model/types';
import { drawPaper, drawPage } from '../render/renderer';
import { cssFont, LABEL_INK, labelBlocks, textHeight } from '../render/text';
import { anchor, midpoint, SIDES } from '../model/connect';
import { SHAPE_DEFS } from '../model/shapes';
import { getImage, onImageReady } from '../storage/assets';
import { columnEdges } from '../model/guides';
import { fillWithPicture } from './imageActions';
import { fail } from '../ui/controls';
import { nightPage, NIGHT_INK } from '../model/night';
import { dropDraft, keepDraft } from '../model/draft';
import { FOLDS, ToolOptions } from './ToolOptions';
import { HandPad } from './HandPad';
import { Signature } from 'lucide-react';
import { handleCursor, toolCursor } from './cursors';
import * as cmd from '../store/commands';
import { type Tool, applyShape, insertItem, useEditor } from '../store/editor';
import { loadInput, penButtons, pressureCurve, tapGesture, tilted, twistGesture, type Twist } from '../model/input';
import { ITEM_TYPE, libraryItem } from '../model/library';
import { worldPaths, type WPath } from '../model/path';
import { finishPen, pen } from './vectorTools';
import { EmptyHint, QuickAdd, SelectionBar } from './Overlays';
import { bindTarget, parentOf, doubleClick, GRID, RULER, guideAt, overlay, pointerDown, selectionFrame, handleAt, type Drag, type Ptr } from './interaction';

export const PAPER = '#fbfbfa';
const INK = '#c0164a';
const GUIDE = '#1fa6dd';

const niceStep = (zoom: number) => [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000].find((v) => v * zoom >= 56) ?? 10000;

const CHARCOAL = '#1c1c1e';

/** Fine lines every grid step, a stronger one every fifth. */
function graphLines(ctx: CanvasRenderingContext2D, step: number, view: { x: number; y: number; zoom: number }, size: { width: number; height: number }, dark: boolean) {
  const k = view.zoom;
  for (const major of [false, true]) {
    ctx.fillStyle = dark ? `rgba(180,186,210,${major ? 0.16 : 0.07})` : `rgba(96,104,130,${major ? 0.22 : 0.1})`;
    for (let i = Math.ceil(view.x / step); i * step < view.x + size.width / k; i++)
      if ((i % 5 === 0) === major) ctx.fillRect(Math.round((i * step - view.x) * k), 0, 1, size.height);
    for (let i = Math.ceil(view.y / step); i * step < view.y + size.height / k; i++)
      if ((i % 5 === 0) === major) ctx.fillRect(0, Math.round((i * step - view.y) * k), size.width, 1);
  }
}

function paintScene(canvas: HTMLCanvasElement) {
  const { view, size, prefs, editing } = useEditor.getState();
  const page = useEditor.getState().page();
  const dpr = window.devicePixelRatio || 1;
  const ctx = canvas.getContext('2d')!;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  // In dark mode an unpainted page is black, and dark ink is shown light.
  const dark = document.documentElement.dataset.theme === 'dark' && !page.background;
  ctx.fillStyle = page.background ?? (dark ? (prefs.darkShade === 'black' ? '#000000' : CHARCOAL) : PAPER);
  ctx.fillRect(0, 0, size.width, size.height);
  const k = view.zoom;
  if (prefs.grid) {
    let step = GRID;
    while (step * k < 14) step *= 5;
    // Graph paper on a dark page, dots on a light one, unless chosen otherwise.
    if ((prefs.gridStyle ?? (dark ? 'lines' : 'dots')) === 'lines') graphLines(ctx, step, view, size, dark);
    else {
    ctx.fillStyle = dark ? 'rgba(170,176,200,.26)' : 'rgba(96,104,130,.28)';
    for (let x = Math.ceil(view.x / step) * step; x < view.x + size.width / k; x += step)
      for (let y = Math.ceil(view.y / step) * step; y < view.y + size.height / k; y += step)
        ctx.fillRect((x - view.x) * k - 0.75, (y - view.y) * k - 0.75, 1.5, 1.5);
    }
  }
  ctx.setTransform(dpr * k, 0, 0, dpr * k, -view.x * dpr * k, -view.y * dpr * k);
  drawPaper(ctx, page, { x: view.x, y: view.y, width: size.width / k, height: size.height / k });
  const shown = prefs.hideNotes
    ? { ...page, objects: Object.fromEntries(Object.entries(page.objects).map(([i, o]) => [i, o.name === 'Sticky note' && o.text ? { ...o, text: { ...o.text, content: '•••', runs: undefined } } : o])) }
    : page;
  const env = {
    image: getImage,
    hidden: editing?.id,
    zoom: k,
    clip: { x: view.x, y: view.y, width: size.width / k, height: size.height / k },
    outline: prefs.outline,
  };
  if (prefs.onion) {
    const { doc } = useEditor.getState();
    const before = doc.pages[doc.pages.findIndex((p) => p.id === doc.activePageId) - 1];
    if (before) {
      // Drawn apart and laid on faintly, so its objects' own see-through settings still apply.
      const ghost = document.createElement('canvas');
      ghost.width = ctx.canvas.width;
      ghost.height = ctx.canvas.height;
      const to = ghost.getContext('2d')!;
      to.setTransform(ctx.getTransform());
      drawPage(to, dark ? nightPage(before) : before, env);
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = 0.25;
      ctx.drawImage(ghost, 0, 0);
      ctx.restore();
    }
  }
  if (prefs.pixels && k > 1) {
    // One pixel per unit, then enlarged without smoothing: what a 1x export will look like.
    const small = document.createElement('canvas');
    small.width = Math.ceil(size.width / k);
    small.height = Math.ceil(size.height / k);
    const to = small.getContext('2d')!;
    to.translate(-view.x, -view.y);
    drawPage(to, dark ? nightPage(shown) : shown, { ...env, zoom: 1 });
    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(small, 0, 0, small.width * k, small.height * k);
    ctx.restore();
  } else drawPage(ctx, dark ? nightPage(shown) : shown, env);
  // Frame names sit above each artboard at a constant screen size.
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.font = '500 11px "Instrument Sans Variable", sans-serif';
  ctx.fillStyle = '#6b7085';
  for (const id of page.order) {
    const o = page.objects[id];
    if (o.type === 'frame' && o.visible) {
      const b = boundsOf(page, id);
      ctx.fillText(o.name, (b.x - view.x) * k, (b.y - view.y) * k - 6);
    }
  }
}

/** A round button with a circular arrow, so turning is recognisable at a glance. */
function drawRotateKnob(ctx: CanvasRenderingContext2D, p: Point) {
  ctx.save();
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.arc(p.x, p.y, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(p.x, p.y, 5, -Math.PI * 0.35, Math.PI * 1.35);
  ctx.stroke();
  const end = { x: p.x + 5 * Math.cos(-Math.PI * 0.35), y: p.y + 5 * Math.sin(-Math.PI * 0.35) };
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.moveTo(end.x + 2.6, end.y + 1.4);
  ctx.lineTo(end.x - 3, end.y + 0.6);
  ctx.lineTo(end.x + 0.4, end.y - 3.6);
  ctx.fill();
  ctx.restore();
}

/** Outlines, anchors and (for the chosen node) handles, in screen space. */
function drawNodes(ctx: CanvasRenderingContext2D, paths: WPath[], sel: [number, number] | null, sc: (p: Point) => Point) {
  ctx.save();
  ctx.setLineDash([]);
  ctx.lineWidth = 1.25;
  ctx.strokeStyle = INK;
  ctx.fillStyle = INK;
  paths.forEach((path, i) => {
    const count = path.closed ? path.nodes.length : path.nodes.length - 1;
    ctx.beginPath();
    if (path.nodes[0]) { const p = sc(path.nodes[0].p); ctx.moveTo(p.x, p.y); }
    for (let k = 0; k < count; k++) {
      const a = path.nodes[k], b = path.nodes[(k + 1) % path.nodes.length];
      const c1 = sc(a.out ?? a.p), c2 = sc(b.in ?? b.p), end = sc(b.p);
      ctx.bezierCurveTo(c1.x, c1.y, c2.x, c2.y, end.x, end.y);
    }
    ctx.stroke();
    path.nodes.forEach((n, k) => {
      const chosen = sel?.[0] === i && sel[1] === k;
      const p = sc(n.p);
      if (chosen) {
        for (const h of [n.in, n.out]) {
          if (!h) continue;
          const q = sc(h);
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(q.x, q.y);
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(q.x, q.y, 3.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      const fill = ctx.fillStyle;
      ctx.fillStyle = chosen ? ctx.strokeStyle : '#ffffff';
      ctx.fillRect(p.x - 3.5, p.y - 3.5, 7, 7);
      ctx.strokeRect(p.x - 3.5, p.y - 3.5, 7, 7);
      ctx.fillStyle = fill;
    });
  });
  ctx.restore();
}

function paintOverlay(canvas: HTMLCanvasElement) {
  const { view, size, prefs, selection, tool, editing } = useEditor.getState();
  const page = useEditor.getState().page();
  const dpr = window.devicePixelRatio || 1;
  const ctx = canvas.getContext('2d')!;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, size.width, size.height);
  const k = view.zoom;
  const sc = (p: Point) => ({ x: (p.x - view.x) * k, y: (p.y - view.y) * k });
  const poly = (pts: Point[], close = true) => {
    ctx.beginPath();
    pts.map(sc).forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
    if (close) ctx.closePath();
    ctx.stroke();
  };
  ctx.lineWidth = 1;
  ctx.strokeStyle = INK;
  if (overlay.hover && !selection.includes(overlay.hover) && page.objects[overlay.hover]) {
    const o = page.objects[overlay.hover];
    ctx.lineWidth = 1.5;
    poly(o.type === 'group' ? corners(boundsOf(page, o.id)) : corners(o, o.rotation));
    ctx.lineWidth = 1;
  }
  if (selection.length > 1)
    for (const id of selection) if (page.objects[id]) poly(corners(page.objects[id].type === 'group' ? boundsOf(page, id) : page.objects[id], page.objects[id].type === 'group' ? 0 : page.objects[id].rotation));
  const target = overlay.anchors ? page.objects[overlay.anchors] : undefined;
  if (target) {
    ctx.fillStyle = '#fff';
    for (const side of SIDES) {
      const p = sc(anchor(target, side).p);
      ctx.beginPath();
      ctx.arc(p.x, p.y, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }
  const { nodes } = useEditor.getState();
  const edited = nodes && selection[0] === nodes.id ? page.objects[nodes.id] : undefined;
  if (edited) drawNodes(ctx, worldPaths(edited), nodes!.sel, sc);
  if (tool === 'pen' && pen.nodes.length) {
    drawNodes(ctx, [{ closed: false, nodes: pen.cursor ? [...pen.nodes, { p: pen.cursor }] : pen.nodes }], [0, pen.nodes.length - 1], sc);
  }
  const frame = !editing && !edited && (tool === 'select' || tool === 'lasso') ? selectionFrame(page, selection, k) : null;
  if (frame) {
    const locked = selection.some((i) => page.objects[i]?.locked);
    const line = frame.handles.some((h) => h.id === 'start');
    if (!line) poly(corners(frame.box, frame.rotation));
    if (!locked) {
      const top = frame.handles.find((h) => h.id === 'n');
      const rot = frame.handles.find((h) => h.id === 'rotate');
      if (top && rot) poly([top.p, rot.p], false);
      for (const h of frame.handles) {
        const p = sc(h.p);
        if (h.id === 'rotate') { drawRotateKnob(ctx, p); continue; }
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        if (line) ctx.arc(p.x, p.y, 4.5, 0, Math.PI * 2);
        else ctx.rect(p.x - 3.5, p.y - 3.5, 7, 7);
        ctx.fill();
        ctx.stroke();
      }
      const c = sc(center(frame.box));
      const label = overlay.angle !== null ? `${overlay.angle}°` : `${Math.round(frame.box.width)} × ${Math.round(frame.box.height)}`;
      const low = Math.max(...corners(frame.box, frame.rotation).map((p) => sc(p).y));
      ctx.font = '500 11px "Instrument Sans Variable", sans-serif';
      const w = ctx.measureText(label).width + 12;
      ctx.fillStyle = INK;
      ctx.beginPath();
      ctx.roundRect(c.x - w / 2, low + 8, w, 18, 4);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, c.x, low + 17.5);
    }
  }
  // Mirror lines, shown while drawing with symmetry on.
  const { pen: ink } = useEditor.getState();
  if (tool === 'pencil' && ink.symmetry && ink.symmetry !== 'off') {
    const c = sc(ink.axis ?? { x: 0, y: 0 });
    const spokes = ink.symmetry === 'x' ? [90] : ink.symmetry === 'y' ? [0] : ink.symmetry === 'both' ? [0, 90] : Array.from({ length: Number(ink.symmetry) }, (_, i) => (i * 180) / Number(ink.symmetry));
    ctx.save();
    ctx.strokeStyle = 'rgba(194,24,75,.45)';
    ctx.setLineDash([6, 6]);
    for (const deg of spokes) {
      const a = (deg * Math.PI) / 180, far = size.width + size.height;
      ctx.beginPath();
      ctx.moveTo(c.x - Math.cos(a) * far, c.y - Math.sin(a) * far);
      ctx.lineTo(c.x + Math.cos(a) * far, c.y + Math.sin(a) * far);
      ctx.stroke();
    }
    ctx.restore();
  }
  // The laser trail fades away and is never saved.
  const now = performance.now();
  overlay.laser = overlay.laser.filter((p) => now - p.t < 900);
  if (overlay.laser.length) {
    ctx.save();
    ctx.lineCap = 'round';
    ctx.shadowColor = '#ff2d55';
    ctx.shadowBlur = 8;
    overlay.laser.forEach((p, i) => {
      if (!i || p.t - overlay.laser[i - 1].t > 200) return;
      const a = sc(overlay.laser[i - 1]), b = sc(p), life = 1 - (now - p.t) / 900;
      ctx.strokeStyle = `rgba(255,45,85,${life})`;
      ctx.lineWidth = 2 + 3 * life;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    });
    ctx.restore();
    requestAnimationFrame(overlay.draw);
  }
  if ((tool === 'pencil' || tool === 'highlighter') && overlay.tip) {
    const p = sc(overlay.tip);
    ctx.save();
    ctx.strokeStyle = 'rgba(128,128,140,.9)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(p.x, p.y, Math.max(2, ((tool === 'highlighter' ? Math.max(14, useEditor.getState().pen.width * 5) : useEditor.getState().pen.width) * view.zoom) / 2), 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
  if ((tool === 'eraser' || tool === 'paint') && overlay.rubber) {
    const p = sc(overlay.rubber);
    ctx.save();
    ctx.strokeStyle = document.documentElement.dataset.theme === 'dark' ? '#f2f2f5' : '#5b5f6b';
    ctx.beginPath();
    const { prefs } = useEditor.getState();
    ctx.arc(p.x, p.y, tool === 'paint' ? ((prefs.paintSize ?? 24) / 2) * view.zoom : (prefs.eraserSize ?? 20) / 2, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
  if (overlay.marquee) {
    const a = sc(overlay.marquee);
    ctx.fillStyle = 'rgba(192,22,74,.08)';
    ctx.fillRect(a.x, a.y, overlay.marquee.width * k, overlay.marquee.height * k);
    ctx.strokeRect(a.x, a.y, overlay.marquee.width * k, overlay.marquee.height * k);
  }
  const vps = useEditor.getState().prefs.vps;
  if (vps?.length) {
    ctx.save();
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(192,22,74,.28)';
    const reach = 4000;
    for (const v of vps) {
      const p = sc(v);
      ctx.beginPath();
      for (let a = 0; a < 24; a++) {
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x + Math.cos((a * Math.PI) / 12) * reach, p.y + Math.sin((a * Math.PI) / 12) * reach);
      }
      ctx.stroke();
      ctx.fillStyle = '#c0164a';
      ctx.beginPath();
      ctx.arc(p.x, p.y, 6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
  if (useEditor.getState().prefs.fisheye) {
    ctx.save();
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(192,22,74,.28)';
    ctx.beginPath();
    for (const line of fisheyeLines(420, 9)) line.forEach((p, i) => { const q = sc(p); if (i) ctx.lineTo(q.x, q.y); else ctx.moveTo(q.x, q.y); });
    const o = sc({ x: 0, y: 0 });
    ctx.moveTo(o.x + 420 * k, o.y);
    ctx.arc(o.x, o.y, 420 * k, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
  if (useEditor.getState().prefs.iso) {
    const { width, height } = useEditor.getState().size;
    const gap = 40 * k, lean = Math.tan(Math.PI / 6), o = sc({ x: 0, y: 0 });
    if (gap > 6) {
      ctx.save();
      ctx.lineWidth = 1;
      ctx.strokeStyle = 'rgba(192,22,74,.18)';
      ctx.beginPath();
      for (let x = o.x % gap; x < width; x += gap) { ctx.moveTo(x, 0); ctx.lineTo(x, height); }
      const step = gap * lean * 2;
      for (const way of [1, -1]) {
        const from = o.y - way * lean * -o.x;
        const reach = lean * width;
        for (let y = (from % step) - Math.ceil(reach / step) * step; y < height + reach; y += step) {
          ctx.moveTo(0, y);
          ctx.lineTo(width, y + way * reach);
        }
      }
      ctx.stroke();
      ctx.restore();
    }
  }
  if (overlay.lasso.length > 1) {
    ctx.setLineDash([4, 4]);
    poly(overlay.lasso);
    ctx.setLineDash([]);
  }
  ctx.strokeStyle = GUIDE;
  for (const g of overlay.guides)
    poly(g.axis === 'x' ? [{ x: g.at, y: g.from }, { x: g.at, y: g.to }] : [{ x: g.from, y: g.at }, { x: g.to, y: g.at }], false);
  for (const m of overlay.marks) {
    // A bar with end ticks across each equal gap.
    const vertical = m.x1 === m.x2;
    for (const [a, b] of [[{ x: m.x1, y: m.y1 }, { x: m.x2, y: m.y2 }], ...[[m.x1, m.y1], [m.x2, m.y2]].map(([x, y]) => [
      { x: x - (vertical ? 4 / k : 0), y: y - (vertical ? 0 : 4 / k) }, { x: x + (vertical ? 4 / k : 0), y: y + (vertical ? 0 : 4 / k) },
    ])]) poly([a, b], false);
  }
  paintAids(ctx, page, view, size);
  if (prefs.rulers && !prefs.turn && !prefs.flip) paintRulers(ctx);
}

/** Column grids and ruler guides are drawing aids: they never appear in an export. */
function paintAids(ctx: CanvasRenderingContext2D, page: Page, view: { x: number; y: number; zoom: number }, size: { width: number; height: number }) {
  const k = view.zoom;
  ctx.save();
  ctx.fillStyle = 'rgba(214,69,90,.09)';
  for (const id of page.order) {
    const o = page.objects[id];
    if (o.type !== 'frame' || !o.visible) continue;
    const edges = columnEdges(o);
    for (let i = 0; i < edges.length; i += 2) ctx.fillRect((edges[i] - view.x) * k, (o.y - view.y) * k, (edges[i + 1] - edges[i]) * k, o.height * k);
  }
  ctx.fillStyle = GUIDE;
  for (const g of page.guides ?? []) {
    if (g.axis === 'x') ctx.fillRect(Math.round((g.at - view.x) * k), 0, 1, size.height);
    else ctx.fillRect(0, Math.round((g.at - view.y) * k), size.width, 1);
  }
  ctx.restore();
}

function paintRulers(ctx: CanvasRenderingContext2D) {
  const { view, size, selection } = useEditor.getState();
  const dark = document.documentElement.dataset.theme === 'dark';
  const k = view.zoom;
  const step = niceStep(k);
  ctx.fillStyle = dark ? '#1f2024' : '#f1f1ef';
  ctx.fillRect(0, 0, size.width, RULER);
  ctx.fillRect(0, 0, RULER, size.height);
  const frame = selectionFrame(useEditor.getState().page(), selection, k);
  if (frame) {
    ctx.fillStyle = 'rgba(192,22,74,.22)';
    ctx.fillRect((frame.box.x - view.x) * k, 0, frame.box.width * k, RULER);
    ctx.fillRect(0, (frame.box.y - view.y) * k, RULER, frame.box.height * k);
  }
  ctx.strokeStyle = ctx.fillStyle = dark ? '#7d8090' : '#8a8d99';
  ctx.font = '9px "Instrument Sans Variable", sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.beginPath();
  for (const axis of ['x', 'y'] as const) {
    const len = axis === 'x' ? size.width : size.height;
    const minor = step / 5;
    for (let i = Math.ceil(view[axis] / minor); i * minor < view[axis] + len / k; i++) {
      const at = Math.round((i * minor - view[axis]) * k) + 0.5;
      if (at < RULER) continue;
      const major = i % 5 === 0;
      const tick = major ? 9 : 4;
      if (axis === 'x') { ctx.moveTo(at, RULER); ctx.lineTo(at, RULER - tick); if (major) ctx.fillText(String(Math.round(i * minor)), at + 3, 3); }
      else {
        ctx.moveTo(RULER, at); ctx.lineTo(RULER - tick, at);
        if (major) { ctx.save(); ctx.translate(3, at - 3); ctx.rotate(-Math.PI / 2); ctx.fillText(String(Math.round(i * minor)), 0, 0); ctx.restore(); }
      }
    }
  }
  ctx.stroke();
  ctx.fillStyle = dark ? '#1f2024' : '#f1f1ef';
  ctx.fillRect(0, 0, RULER, RULER);
}

export function Canvas({ onMenu, onFiles }: { onMenu: (p: Point) => void; onFiles: (f: File[], at: Point) => void }) {
  const host = useRef<HTMLDivElement>(null);
  const scene = useRef<HTMLCanvasElement>(null);
  const over = useRef<HTMLCanvasElement>(null);
  const space = useRef(false);
  const [cursor, setCursor] = useState('');
  const tool = useEditor((s) => s.tool);
  const turn = useEditor((s) => s.prefs.turn ?? 0);
  const flip = useEditor((s) => !!s.prefs.flip);
  useEffect(() => setCursor(''), [tool]);

  // Layout effect: input and the initial view must be ready before the canvas is first seen.
  useLayoutEffect(() => {
    const el = host.current!, a = scene.current!, b = over.current!;
    let queued = 0;
    let dirtyScene = true;
    const flush = () => {
      queued = 0;
      if (dirtyScene) paintScene(a);
      dirtyScene = false;
      paintOverlay(b);
    };
    const request = (sceneToo: boolean) => {
      dirtyScene ||= sceneToo;
      queued ||= requestAnimationFrame(flush);
    };
    overlay.draw = () => request(false);
    pen.redraw = overlay.draw;

    const unsub = useEditor.subscribe((s, prev) => {
      const sceneChanged = s.doc !== prev.doc || s.view !== prev.view || s.prefs !== prev.prefs || s.editing !== prev.editing || s.size !== prev.size;
      request(sceneChanged);
      // Picking another tool finishes an open pen outline.
      if (prev.tool === 'pen' && s.tool !== 'pen' && pen.nodes.length) finishPen(false, parentOf, false);
    });
    const unsubImages = onImageReady(() => request(true));
    // Fonts added to the project need loading before text can be drawn in them.
    const fonts = () => void loadFonts(useEditor.getState().doc).then((added) => added && request(true));
    fonts();
    const unsubFonts = useEditor.subscribe((s, prev) => s.doc.assets !== prev.doc.assets && fonts());
    const fontsDone = () => request(true);
    document.fonts.addEventListener('loadingdone', fontsDone);

    let first = true;
    const resize = () => {
      // Layout size, which turning the view does not change.
      const width = el.clientWidth, height = el.clientHeight;
      const dpr = window.devicePixelRatio || 1;
      for (const c of [a, b]) {
        c.width = Math.round(width * dpr);
        c.height = Math.round(height * dpr);
      }
      useEditor.setState({ size: { width, height } });
      if (first && width > 1) { first = false; fitAll(); }
      request(true);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(el);

    // --- pointer input ---
    const pointers = new Map<number, Point>();
    let drag: Drag | null = null;
    let pinch: { dist: number; mid: Point } | null = null;
    // Screen positions, so a turning view does not feed back into the twist being measured.
    const raw = new Map<number, Point>();
    let twist: { from: number; turn: number; apart: number; is: Twist } | null = null;
    const angle = () => { const [a, b] = [...raw.values()]; return (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI; };
    const apart = () => { const [a, b] = [...raw.values()]; return Math.hypot(b.x - a.x, b.y - a.y) || 1; };
    const local = (e: PointerEvent | WheelEvent | MouseEvent) => {
      const { turn: turned = 0, flip: mirrored } = useEditor.getState().prefs;
      const r = el.getBoundingClientRect(), a = -(turned * Math.PI) / 180, side = mirrored ? -1 : 1;
      if (!a && !mirrored) return { x: e.clientX - r.left, y: e.clientY - r.top };
      // Undo the turn about the middle, which a turn leaves where it was.
      const x = e.clientX - r.left - r.width / 2, y = e.clientY - r.top - r.height / 2;
      return { x: side * (x * Math.cos(a) - y * Math.sin(a)) + el.clientWidth / 2, y: x * Math.sin(a) + y * Math.cos(a) + el.clientHeight / 2 };
    };
    const world = (p: Point) => {
      const { view } = useEditor.getState();
      return { x: view.x + p.x / view.zoom, y: view.y + p.y / view.zoom };
    };
    const ptr = (e: PointerEvent): Ptr => ({
      screen: local(e), world: world(local(e)), shift: e.shiftKey, alt: e.altKey, button: e.button,
      pressure: e.pointerType === 'pen' ? pressureCurve(input.tilt && useEditor.getState().tool === 'pencil' ? tilted(e.pressure || 0.5, e.tiltX, e.tiltY) : e.pressure || 0.5, input.softness) : 0.5, stylus: e.pointerType === 'pen',
    });
    let input = loadInput();
    let borrowed: Tool | null = null;
    const touches = new Map<number, Point>();
    let tap: { at: number; fingers: number; moved: number } | null = null;
    const zoomAt = (p: Point, zoom: number) => {
      const w = world(p);
      useEditor.getState().setView({ zoom });
      const z = useEditor.getState().view.zoom;
      useEditor.getState().setView({ x: w.x - p.x / z, y: w.y - p.y / z });
    };

    // Controls floating over the canvas (text editor, shape suggestion) keep their own events.
    const onControl = (e: Event) => !!(e.target as Element).closest('.hand-pad, button, input, select, a, label, .tool-options, .suggest, textarea, .badge, dialog, .pin-wrap, .votes, .cell-editor, .run-bar, .floatbar, .quick-add, .tour');
    // Press and hold with a finger opens the quick menu.
    let holding = 0, held: Point | null = null;
    const release = () => { clearTimeout(holding); held = null; };
    const hold = (e: PointerEvent) => {
      release();
      if (e.pointerType !== 'touch' || !e.isPrimary || onControl(e) || useEditor.getState().tool !== 'select') return;
      held = { x: e.clientX, y: e.clientY };
      holding = window.setTimeout(() => {
        useEditor.getState().cancel();
        drag = null;
        menu(new MouseEvent('contextmenu', { clientX: held!.x, clientY: held!.y }));
      }, 550);
    };
    // The stage includes the panels that float over the board, so that fingers and wheels on them still count.
    const stage = el.parentElement!;
    const onBoard = (e: Event) => el.contains(e.target as Node) && !onControl(e);
    /** Fingers resting on a panel: they join a finger on the board to move or zoom it. */
    const resting = new Map<number, { at: Point; screen: Point }>();
    const forget = (e: PointerEvent) => { resting.delete(e.pointerId); };
    const startPinch = () => {
      release();
      twist = { from: angle(), turn: useEditor.getState().prefs.turn ?? 0, apart: apart(), is: 'open' };
      drag = null;
      useEditor.getState().cancel();
      const [p, q] = [...pointers.values()];
      pinch = { dist: Math.hypot(p.x - q.x, p.y - q.y), mid: { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 } };
    };
    const join = (id: number, f: { at: Point; screen: Point }) => { pointers.set(id, f.at); raw.set(id, f.screen); resting.delete(id); };
    const down = (e: PointerEvent) => {
      const finger = e.pointerType === 'touch';
      // The first finger down means no others are: anything still listed was lost on the way up.
      if (finger && e.isPrimary) { resting.clear(); pointers.clear(); raw.clear(); touches.clear(); pinch = null; }
      if (!onBoard(e)) {
        // the round tool button is dragged by itself: it is not half of a pinch
        if (!finger || e.button === 2 || (e.target as Element).closest('.tool-round')) return;
        resting.set(e.pointerId, { at: local(e), screen: { x: e.clientX, y: e.clientY } });
        if (pointers.size === 1) { join(e.pointerId, resting.get(e.pointerId)!); startPinch(); }
        return;
      }
      hold(e);
      if (e.button === 2) return;
      // Finish any text being typed before the canvas takes the pointer.
      (document.activeElement as HTMLElement | null)?.blur?.();
      e.preventDefault();
      el.setPointerCapture(e.pointerId);
      input = loadInput();
      if (e.pointerType === 'touch') {
        if (!touches.size) tap = { at: e.timeStamp, fingers: 0, moved: 0 };
        touches.set(e.pointerId, local(e));
        if (tap) tap.fingers = Math.max(tap.fingers, touches.size);
      }
      pointers.set(e.pointerId, local(e));
      raw.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (finger && pointers.size === 1 && resting.size) join(...[...resting][0]);
      if (pointers.size === 2) { startPinch(); return; }
      overlay.hover = null;
      // The panel makes way for the drawing, unless panels are to stay put. Picking a colour keeps it.
      if (!e.altKey && !loadUi().steady && FOLDS.includes(useEditor.getState().tool)) useEditor.setState({ panelFolded: true });
      const asked = e.pointerType === 'pen' ? penButtons(e.button, e.buttons) : 'draw';
      // The eraser end of a pen erases, whatever tool is chosen, then hands the tool back.
      const painting = useEditor.getState().tool === 'paint';
      if (asked === 'erase' && !painting) { borrowed = useEditor.getState().tool; useEditor.getState().setTool('eraser'); }
      const fingerPans = input.penOnly && e.pointerType === 'touch' && useEditor.getState().tool !== 'select';
      overlay.tip = null;
      drag = pointerDown(asked === 'erase' ? { ...ptr(e), button: 0, erase: painting } : ptr(e), space.current || asked === 'pan' || fingerPans);
      if (drag?.cursor) setCursor(drag.cursor);
    };
    const moveEv = (e: PointerEvent) => {
      const rest = resting.get(e.pointerId);
      if (rest) { rest.at = local(e); rest.screen = { x: e.clientX, y: e.clientY }; }
      // Over a panel, only the fingers and strokes already being followed matter.
      if (!pointers.has(e.pointerId) && !el.contains(e.target as Node)) return;
      if (held && Math.hypot(e.clientX - held.x, e.clientY - held.y) > 8) release();
      if (pointers.has(e.pointerId)) { pointers.set(e.pointerId, local(e)); raw.set(e.pointerId, { x: e.clientX, y: e.clientY }); }
      if (pinch && twist && raw.size === 2) {
        const by = ((angle() - twist.from + 540) % 360) - 180;
        twist.is = twistGesture(twist.is, by, apart() / twist.apart);
        if (twist.is === 'turn') {
          const next = Math.round(twist.turn + by);
          useEditor.getState().setPrefs({ turn: Math.abs(next % 360) < 6 ? 0 : next % 360 });
        }
      }
      const from = touches.get(e.pointerId);
      if (tap && from) tap.moved = Math.max(tap.moved, Math.hypot(local(e).x - from.x, local(e).y - from.y));
      if (pen.nodes.length && useEditor.getState().tool === 'pen') {
        pen.cursor = e.buttons ? null : world(local(e));
        request(false);
      }
      if (pinch && pointers.size === 2) {
        const [p, q] = [...pointers.values()];
        const dist = Math.hypot(p.x - q.x, p.y - q.y);
        const mid = { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 };
        const { view } = useEditor.getState();
        useEditor.getState().setView({ x: view.x - (mid.x - pinch.mid.x) / view.zoom, y: view.y - (mid.y - pinch.mid.y) / view.zoom });
        zoomAt(mid, useEditor.getState().view.zoom * (dist / pinch.dist));
        pinch = { dist, mid };
        return;
      }
      if (drag) {
        for (const c of e.getCoalescedEvents?.().length && ['pencil', 'paint'].includes(useEditor.getState().tool) ? e.getCoalescedEvents() : [e]) drag.move(ptr(c));
        request(false);
        return;
      }
      const s = useEditor.getState();
      if (s.tool === 'eraser' || s.tool === 'paint') { overlay.rubber = world(local(e)); request(false); }
      if (s.tool === 'pencil' || s.tool === 'highlighter') { overlay.tip = world(local(e)); request(false); }
      else overlay.tip = null;
      if (s.tool === 'connector') {
        const id = bindTarget(s.page(), world(local(e)));
        if (id !== overlay.anchors) { overlay.anchors = id; request(false); }
      }
      if (s.tool === 'select') {
        const hit = hitTest(s.page(), world(local(e)), 4 / s.view.zoom, s.entered);
        if (hit !== overlay.hover) { overlay.hover = hit; request(false); }
        const at = world(local(e));
        const handle = handleAt(at);
        const spot = local(e), ruled = s.prefs.rulers ? (spot.y <= RULER ? 'row-resize' : spot.x <= RULER ? 'col-resize' : '') : '';
        const line = !handle && !hit ? guideAt(at) : -1;
        const turned = handle ? selectionFrame(s.page(), s.selection, s.view.zoom)!.rotation : 0;
        if (!space.current) setCursor(onControl(e) ? '' : ruled ? ruled : line >= 0 ? (s.page().guides![line].axis === 'x' ? 'col-resize' : 'row-resize') : handle ? handleCursor(handle, turned) : hit ? (s.page().objects[hit].locked ? 'not-allowed' : 'move') : '');
      }
    };
    const up = (e: PointerEvent) => {
      if (!pointers.has(e.pointerId)) return;
      release();
      pointers.delete(e.pointerId);
      raw.delete(e.pointerId);
      if (touches.delete(e.pointerId) && !touches.size && tap) {
        const meant = input.taps && e.type === 'pointerup' ? tapGesture({ fingers: tap.fingers, ms: e.timeStamp - tap.at, moved: tap.moved }) : null;
        tap = null;
        if (meant) { drag = null; pinch = null; useEditor.getState().cancel(); useEditor.getState()[meant](); return; }
      }
      if (pinch) { if (pointers.size < 2) pinch = null; return; }
      drag?.up(ptr(e));
      drag = null;
      if (borrowed) { useEditor.getState().setTool(borrowed); borrowed = null; }
      setCursor(space.current ? 'grab' : '');
      request(false);
    };
    const wheel = (e: WheelEvent) => {
      if (!el.contains(e.target as Node)) {
        const panel = (e.target as Element).closest('.tool-options, .tool-hint, .level-view');
        // A panel that has more to show scrolls itself.
        if (!panel || (!e.ctrlKey && !e.metaKey && panel.scrollHeight > panel.clientHeight + 1)) return;
      }
      e.preventDefault();
      const { view } = useEditor.getState();
      if (e.ctrlKey || e.metaKey) zoomAt(local(e), view.zoom * Math.exp(-Math.max(-60, Math.min(60, e.deltaY)) * 0.008));
      else {
        const [dx, dy] = e.shiftKey && !e.deltaX ? [e.deltaY, 0] : [e.deltaX, e.deltaY];
        useEditor.getState().setView({ x: view.x + dx / view.zoom, y: view.y + dy / view.zoom });
      }
    };
    const dbl = (e: MouseEvent) => {
      if (onControl(e)) return;
      if (useEditor.getState().tool === 'select') doubleClick(world(local(e)));
      else if (useEditor.getState().tool === 'pen') finishPen(false, parentOf);
    };
    const menu = (e: MouseEvent) => {
      e.preventDefault();
      const s = useEditor.getState();
      const hit = hitTest(s.page(), world(local(e)), 4 / s.view.zoom, s.entered);
      if (hit && !s.selection.includes(hit)) s.select([hit]);
      if (!hit) s.select([]);
      onMenu({ x: e.clientX, y: e.clientY });
    };
    const key = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      // A button keeps focus after a mouse click; only keyboard focus should claim Space.
      if (e.code !== 'Space' || t.closest('input,textarea,select,dialog') || t.matches('button:focus-visible')) return;
      e.preventDefault();
      space.current = e.type === 'keydown';
      setCursor(space.current ? 'grab' : '');
    };
    const drop = (e: DragEvent) => {
      e.preventDefault();
      if (e.dataTransfer?.files.length) {
        // One picture dropped on a photo slot fills it.
        const files = [...e.dataTransfer.files], s = useEditor.getState();
        const under = hitTest(s.page(), world(local(e)), 4 / s.view.zoom, s.entered);
        const slot = under ? s.page().objects[under] : undefined;
        if (files.length === 1 && files[0].type.startsWith('image/') && slot?.meta?.slot) return void fillWithPicture(slot.id, files[0]).catch(fail);
        return onFiles(files, world(local(e)));
      }
      const item = libraryItem(e.dataTransfer?.getData(ITEM_TYPE) ?? '');
      if (item) insertItem(item, world(local(e)));
    };
    const over_ = (e: DragEvent) => e.preventDefault();

    // Switching light and dark repaints the canvas at once.
    const themes = new MutationObserver(() => request(true));
    themes.observe(document.documentElement, { attributeFilter: ['data-theme'] });
    const held2 = (e: TouchEvent) => { if (pinch && e.cancelable) e.preventDefault(); };
    stage.addEventListener('pointerdown', down);
    stage.addEventListener('pointermove', moveEv);
    stage.addEventListener('pointerup', up);
    stage.addEventListener('pointercancel', up);
    stage.addEventListener('wheel', wheel, { passive: false });
    stage.addEventListener('touchmove', held2, { passive: false });
    // A panel can be redrawn under a finger, so its lifting is heard at the window.
    window.addEventListener('pointerup', forget);
    window.addEventListener('pointercancel', forget);
    el.addEventListener('dblclick', dbl);
    el.addEventListener('contextmenu', menu);
    el.addEventListener('drop', drop);
    el.addEventListener('dragover', over_);
    window.addEventListener('keydown', key);
    window.addEventListener('keyup', key);
    return () => {
      themes.disconnect();
      unsub();
      unsubImages();
      unsubFonts();
      pen.nodes = [];
      document.fonts.removeEventListener('loadingdone', fontsDone);
      ro.disconnect();
      cancelAnimationFrame(queued);
      for (const [t, f] of [['pointerdown', down], ['pointermove', moveEv], ['pointerup', up], ['pointercancel', up], ['wheel', wheel], ['touchmove', held2]] as const)
        stage.removeEventListener(t, f as EventListener);
      for (const [t, f] of [['dblclick', dbl], ['contextmenu', menu], ['drop', drop], ['dragover', over_]] as const) el.removeEventListener(t, f as EventListener);
      window.removeEventListener('pointerup', forget);
      window.removeEventListener('pointercancel', forget);
      window.removeEventListener('keydown', key);
      window.removeEventListener('keyup', key);
    };
  }, [onMenu, onFiles]);

  // What floats beside an object follows it round the board but stays upright.
  const upright = turn || flip ? { '--unturn': `${flip ? turn : -turn}deg`, '--unflip': flip ? '-1 1' : '1' } : {};
  return (
    <>
    <div ref={host} className="canvas-host" data-turned={turn || undefined} data-view={turn || flip ? true : undefined} style={{ ...upright, cursor: cursor || toolCursor(tool), transform: turn || flip ? `rotate(${turn}deg) scaleX(${flip ? -1 : 1})` : undefined }} role="application" aria-label="Drawing canvas" id="canvas" tabIndex={0} aria-describedby="canvas-help">
      <p id="canvas-help" className="sr-only">Tab or full stop selects the next object, comma the one before. Arrows move it, Alt with arrows resizes it, Alt with comma or full stop turns it, Enter types in it.</p>
      <canvas ref={scene} />
      <canvas ref={over} />
      <TextEditor />
      <CellEditor />
      <Pins />
      <Attachments />
      <ShapeSuggestion />
      <QuickAdd />
      <SelectionBar onMenu={onMenu} />
    </div>
    {/* Panels sit outside the board, so turning or flipping the view leaves them alone. */}
    <EmptyHint />
    <ToolOptions />
    {(!!turn || flip) && <button type="button" className="btn level-view" onClick={() => useEditor.getState().setPrefs({ turn: 0, flip: false })}>Level the view</button>}
    </>
  );
}

function TextEditor() {
  const editing = useEditor((s) => s.editing);
  return editing ? <TextArea key={editing.id} /> : null;
}

function TextArea() {
  const obj = useEditor((s) => s.editing)!;
  const view = useEditor((s) => s.view);
  const [value, setValue] = useState(obj.text!.content);
  const latest = useRef(value);
  latest.current = value;
  const finished = useRef(false);
  const [runs, setRuns] = useState(obj.text!.runs);
  const latestRuns = useRef(runs);
  latestRuns.current = runs;
  const area = useRef<HTMLTextAreaElement>(null);
  const [selected, setSelected] = useState(false);
  const t = obj.text!;
  const hand = useEditor((s) => s.handwriting);
  /** Replaces the selected words, or adds at the cursor, as the keyboard would. */
  const type = (insert: string, erase = 0) => {
    const el = area.current!;
    const from = Math.max(0, el.selectionStart - erase), to = el.selectionEnd;
    const next = latest.current.slice(0, from) + insert + latest.current.slice(to);
    setRuns(shiftRuns(latestRuns.current, latest.current, next));
    latest.current = next;
    setValue(next);
    requestAnimationFrame(() => el.setSelectionRange(from + insert.length, from + insert.length));
  };
  /** Styles the selected characters; with `toggle`, a second press takes the style off again. */
  const styleSelection = (change: RunStyle, toggle?: keyof RunStyle) => {
    const el = area.current!;
    const { selectionStart: from, selectionEnd: to } = el;
    if (from === to) return;
    const on = toggle && runs?.some((r) => r.from <= from && r.to >= to && r[toggle] === change[toggle]);
    setRuns(styleRange(runs, from, to, on ? { [toggle]: undefined } : change, value.length));
  };
  // Text objects edit in place; labels are edited in the middle of their shape or connector.
  const label = obj.type !== 'text';
  const inner = obj.type === 'connector'
    ? { x: midpoint(obj).x - 80, y: midpoint(obj).y, width: 160, height: 0 }
    : label ? labelBlocks(obj).blocks[0] : obj;
  const width = inner.width;
  const height = Math.max(t.size * t.lineHeight, textHeight({ ...t, content: value }, width));
  const top = obj.type === 'connector' ? inner.y - height / 2 : inner.y;

  const finish = () => {
    if (finished.current) return;
    finished.current = true;
    dropDraft();
    const s = useEditor.getState();
    const content = latest.current.replace(/\s+$/, '');
    const styles = latestRuns.current;
    const changed = JSON.stringify(styles) !== JSON.stringify(t.runs);
    const exists = !!s.page().objects[obj.id];
    useEditor.setState({ editing: null });
    if (label) {
      // A shape grows to fit its label (a sticky note never clips); emptying it removes the label only.
      const text = content ? { ...t, content, runs: styles } : undefined;
      const grow = obj.type === 'connector' || !content ? obj.height : obj.shape && SHAPE_DEFS[obj.shape]?.label === 'below' ? obj.height : Math.max(obj.height, labelBlocks({ ...obj, text: { ...t, content } }).height);
      if (!exists) return;
      if (changed || content !== (s.page().objects[obj.id].text?.content ?? '')) s.commit((p) => cmd.patch(p, [obj.id], () => ({ text, height: grow })));
    } else {
      const next = { ...obj, height: textHeight({ ...t, content }, obj.width), text: { ...t, content, runs: styles } };
      if (!content) { if (exists) s.commit((p) => cmd.remove(p, [obj.id])); return; }
      if (!exists) s.commit((p) => cmd.addObj(p, next));
      else if (changed || content !== t.content) s.commit((p) => cmd.patch(p, [obj.id], () => ({ text: next.text, height: next.height })));
    }
    s.select([obj.id]);
  };

  // Kept on every keystroke until the box is placed.
  useEffect(() => {
    if (finished.current || label) return;
    const s = useEditor.getState();
    keepDraft({ doc: s.doc.id, page: s.doc.activePageId, obj, content: value, runs });
  }, [value, runs, obj, label]);

  return (
    <>
    {selected && (
      <div className="floatbar run-bar" role="toolbar" aria-label="Style selected words"
        style={{ left: (inner.x + width / 2 - view.x) * view.zoom, top: Math.max(8, (top - view.y) * view.zoom - 46) }}
        onPointerDown={(e) => { e.stopPropagation(); if (!(e.target as Element).closest('select,input')) e.preventDefault(); }}>
        <button type="button" className="icon-btn" aria-label="Bold words" title="Bold  (Ctrl+B)" onClick={() => styleSelection({ weight: 700 }, 'weight')}>B</button>
        <button type="button" className="icon-btn" aria-label="Italic words" title="Italic  (Ctrl+I)" onClick={() => styleSelection({ italic: true }, 'italic')}><i>I</i></button>
        <button type="button" className="icon-btn" aria-label="Underline words" title="Underline  (Ctrl+U)" onClick={() => styleSelection({ underline: true }, 'underline')}><u>U</u></button>
        <button type="button" className="icon-btn" aria-label="Bigger words" title="Bigger" onClick={() => styleSelection({ scale: 1.5 }, 'scale')}>A+</button>
        <button type="button" className="icon-btn" aria-label="Smaller words" title="Smaller" onClick={() => styleSelection({ scale: 0.75 }, 'scale')}>A−</button>
        <button type="button" className="icon-btn" aria-label="Highlight words" title="Highlight" onClick={() => styleSelection({ bg: '#ffe680' }, 'bg')}><mark>H</mark></button>
        <button type="button" className="icon-btn" aria-label="Superscript" title="Superscript" onClick={() => styleSelection({ script: 'sup' }, 'script')}>x²</button>
        <button type="button" className="icon-btn" aria-label="Subscript" title="Subscript" onClick={() => styleSelection({ script: 'sub' }, 'script')}>x₂</button>
        <button type="button" className="icon-btn" aria-label="Link words" title="Link" onClick={() => {
          const el = area.current!, from = el.selectionStart, to = el.selectionEnd;
          const url = window.prompt('Web address for these words (leave empty to remove)', 'https://');
          if (url === null) return;
          setRuns(styleRange(runs, from, to, { link: /^(https?:\/\/.|mailto:.)/i.test(url) ? url : undefined }, value.length));
        }}>↗</button>
        {SWATCHES.slice(0, 8).map((c) => (
          <button key={c} type="button" className="swatch" style={{ background: c }} aria-label={`Colour words ${c}`} onClick={() => styleSelection({ color: c })} />
        ))}
        <FontPicker label="Font for words" value="" onChange={(font) => { styleSelection({ font }); area.current?.focus(); }} />
      </div>
    )}
    {hand ? (
      <HandPad
        onText={type}
        onBackspace={() => type('', area.current!.selectionStart === area.current!.selectionEnd ? 1 : 0)}
        onReplace={(old, by) => {
          const at = latest.current.lastIndexOf(old);
          if (at < 0) return;
          const next = latest.current.slice(0, at) + by + latest.current.slice(at + old.length);
          setRuns(shiftRuns(latestRuns.current, latest.current, next));
          latest.current = next;
          setValue(next);
        }}
        onClose={() => { useEditor.setState({ handwriting: false }); area.current?.focus(); }}
      />
    ) : (
      <button type="button" className="btn hand-toggle" style={{ left: (inner.x - view.x) * view.zoom, top: (top - view.y + height) * view.zoom + 10 }}
        onPointerDown={(e) => { e.stopPropagation(); e.preventDefault(); }} onClick={() => useEditor.setState({ handwriting: true })}>
        <Signature size={14} aria-hidden /> Write by hand
      </button>
    )}
    <textarea
      ref={area}
      autoFocus
      aria-label="Text content"
      className="text-editor"
      value={value}
      placeholder="Type…"
      // The device keyboard's spelling help: correction, capitals and suggestions.
      spellCheck
      autoCorrect="on"
      autoCapitalize="sentences"
      onChange={(e) => { setRuns(shiftRuns(runs, value, e.target.value)); setValue(e.target.value); }}
      onSelect={(e) => setSelected(e.currentTarget.selectionStart !== e.currentTarget.selectionEnd)}
      // Using the style bar must not end the edit.
      onBlur={(e) => { if (!(e.relatedTarget as Element | null)?.closest('.run-bar, .hand-pad, .hand-toggle')) finish(); }}
      onPointerDown={(e) => e.stopPropagation()}
      onDoubleClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === 'Escape' || (e.key === 'Enter' && (e.ctrlKey || e.metaKey))) e.currentTarget.blur();
        const mark = (e.ctrlKey || e.metaKey) && { b: 'weight', i: 'italic', u: 'underline' }[e.key.toLowerCase()];
        if (mark) {
          e.preventDefault();
          styleSelection({ [mark]: mark === 'weight' ? 700 : true }, mark as keyof RunStyle);
        }
      }}
      style={{
        left: (inner.x - view.x) * view.zoom,
        top: (top - view.y) * view.zoom,
        width,
        height,
        font: cssFont(t),
        lineHeight: t.lineHeight,
        letterSpacing: t.letterSpacing,
        textAlign: t.align,
        color: nightInk(label ? t.color ?? LABEL_INK : obj.fill ?? '#000', label && !!obj.fill),
        transform: `scale(${view.zoom}) translate(${width / 2}px, ${height / 2}px) rotate(${obj.rotation}deg) translate(${-width / 2}px, ${-height / 2}px)`,
      }}
    />
    </>
  );
}

/** Matches the canvas: dark words being typed on a black canvas are shown light. */
function nightInk(color: string, onFill: boolean) {
  const night = !onFill && document.documentElement.dataset.theme === 'dark' && !useEditor.getState().page().background;
  return night && ['#000', '#000000', '#1c1d21'].includes(color) ? NIGHT_INK : color;
}

function CellEditor() {
  const cell = useEditor((s) => s.cell);
  return cell ? <CellInput key={`${cell.id}:${cell.row}:${cell.col}`} {...cell} /> : null;
}

/** Types into one table cell. Enter moves down, Tab across. */
function CellInput({ id, row, col }: { id: string; row: number; col: number }) {
  const o = useEditor((s) => s.page().objects[id]);
  const view = useEditor((s) => s.view);
  const [value, setValue] = useState(o?.table?.cells[row]?.[col] ?? '');
  const done = useRef(false);
  if (!o?.table) return null;
  const box = cellBoxes(o).find((c) => c.row === row && c.col === col)!;
  const finish = (next: [number, number] | null) => {
    if (done.current) return;
    done.current = true;
    if (value !== o.table!.cells[row][col]) useEditor.getState().commit((p) => cmd.patch(p, [id], (x) => ({ table: setCell(x, row, col, value).table })));
    const inside = next && o.table!.cells[next[0]]?.[next[1]] !== undefined;
    useEditor.setState({ cell: inside ? { id, row: next[0], col: next[1] } : null });
  };
  return (
    <input
      autoFocus
      aria-label={`Cell ${row + 1}, ${col + 1}`}
      className="cell-editor"
      value={value}
      onFocus={(e) => e.target.select()}
      onChange={(e) => setValue(e.target.value)}
      onBlur={() => finish(null)}
      onPointerDown={(e) => e.stopPropagation()}
      onDoubleClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === 'Enter') finish([row + 1, col]);
        if (e.key === 'Escape') finish(null);
        if (e.key === 'Tab') {
          e.preventDefault();
          const last = o.table!.cells[0].length - 1;
          finish(e.shiftKey ? (col ? [row, col - 1] : [row - 1, last]) : col < last ? [row, col + 1] : [row + 1, 0]);
        }
      }}
      style={{ left: (box.x - view.x) * view.zoom, top: (box.y - view.y) * view.zoom, width: box.width * view.zoom, height: box.height * view.zoom, font: cssFont({ ...o.text!, size: o.text!.size * view.zoom }) }}
    />
  );
}

function ShapeSuggestion() {
  const sug = useEditor((s) => s.suggestion);
  const view = useEditor((s) => s.view);
  if (!sug) return null;
  const b = sug.obj;
  return (
    <div className="suggest" style={{ left: (b.x - view.x) * view.zoom, top: (b.y + b.height - view.y) * view.zoom + 10 }}
      onPointerDown={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()}>
      <button type="button" className="btn primary" onClick={() => applyShape(sug)}>Make it a {sug.name}</button>
      <button type="button" className="btn" onClick={() => useEditor.setState({ suggestion: null })}>Keep drawing</button>
    </div>
  );
}

/** Fits everything (or the selection) into the viewport. */
export function fitAll(selectionOnly = false) {
  const s = useEditor.getState();
  const page = s.page();
  const ids = selectionOnly && s.selection.length ? s.selection : page.order.filter((i) => page.objects[i].visible);
  if (!ids.length) return s.setView({ zoom: 1, x: -s.size.width / 2, y: -s.size.height / 2 });
  const boxes = ids.map((i) => boundsOf(page, i));
  const x = Math.min(...boxes.map((b) => b.x)), y = Math.min(...boxes.map((b) => b.y));
  const w = Math.max(...boxes.map((b) => b.x + b.width)) - x, h = Math.max(...boxes.map((b) => b.y + b.height)) - y;
  const pad = s.size.width < 700 ? 32 : 80;
  const zoom = Math.min(selectionOnly ? 4 : 1, (s.size.width - pad * 2) / (w || 1), (s.size.height - pad * 2) / (h || 1));
  s.setView({ zoom });
  const z = useEditor.getState().view.zoom;
  s.setView({ x: x + w / 2 - s.size.width / (2 * z), y: y + h / 2 - s.size.height / (2 * z) });
}

export function zoomTo(zoom: number) {
  const s = useEditor.getState();
  const c = { x: s.view.x + s.size.width / (2 * s.view.zoom), y: s.view.y + s.size.height / (2 * s.view.zoom) };
  s.setView({ zoom });
  const z = useEditor.getState().view.zoom;
  s.setView({ x: c.x - s.size.width / (2 * z), y: c.y - s.size.height / (2 * z) });
}

export const viewCenter = (): Point => {
  const { view, size } = useEditor.getState();
  return { x: view.x + size.width / (2 * view.zoom), y: view.y + size.height / (2 * view.zoom) };
};
