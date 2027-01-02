import { MARKS } from '../model/gradientInk';
import { inkPhase } from '../model/gradientInk';
import { cellAt } from '../model/table';
import { fillAt } from '../model/bucket';
import { paintDrag } from './paintDrag';
import { isScribble, scratchedOut } from '../model/ink';
import { toast } from '../ui/controls';
import { mirrors } from '../model/symmetry';
import { eraseStroke } from '../model/erase';
import { snapPerspective, wrapCopies } from '../model/sketch';
import { snapIso } from '../model/solid';
import { cutArea, addCut } from '../model/cuts';
import { bendPoint, midpoint } from '../model/connect';
// Pointer handling for the canvas. All geometry is in world units; `zoom` converts pixel tolerances.
import { intersects, boxFromPoints, center, contains, containsBox, corners, hitObj, inPolygon, lineGeometry, rotate, simplify } from '../model/geometry';
import { columnEdges } from '../model/guides';
import { ruled, rulerBody } from '../model/offset';
import { createObj, textStyle, uid } from '../model/factory';
import { ancestors, boundsOf, hitTest, selectionBounds, topLevel } from '../model/tree';
import type { Box, ConnEnd, Obj, Page, Point } from '../model/types';
import * as cmd from '../store/commands';
import { applyShape, editPath, recognizeStroke, useEditor, type Tool } from '../store/editor';
import { anchor, bindable, connectorEnds, SIDES } from '../model/connect';
import { nodeDoubleClick, nodeDown, penDown } from './vectorTools';

export const GRID = 20;
/** Ruler thickness in screen pixels. */
export const RULER = 20;
export type Handle = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w' | 'rotate' | 'start' | 'end' | 'bend';
export const HANDLES: Handle[] = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];
const UNIT: Record<string, Point> = {
  nw: { x: 0, y: 0 }, n: { x: 0.5, y: 0 }, ne: { x: 1, y: 0 }, e: { x: 1, y: 0.5 },
  se: { x: 1, y: 1 }, s: { x: 0.5, y: 1 }, sw: { x: 0, y: 1 }, w: { x: 0, y: 0.5 },
};

import { spacingSnap, type Mark } from '../model/spacing';
export interface Guide { axis: 'x' | 'y'; at: number; from: number; to: number }
/** Transient visuals drawn on the overlay canvas. */
export const overlay: { marks: Mark[]; guides: Guide[]; marquee: Box | null; lasso: Point[]; hover: string | null; anchors: string | null; angle: number | null; rubber: Point | null; /** where the brush would land */ tip?: Point | null; laser: (Point & { t: number })[]; draw: () => void } = {
  marks: [], guides: [], marquee: null, lasso: [], hover: null, anchors: null, angle: null, rubber: null, laser: [], draw: () => {},
};

/** How far the rotate handle stands above the selection, in screen pixels. */
export const ROTATE_OFFSET = 32;

export interface Frame {
  box: Box;
  rotation: number;
  handles: { id: Handle; p: Point }[];
  single: Obj | null;
}

/** Selection outline and handle positions, shared by hit testing and drawing. */
export function selectionFrame(page: Page, ids: string[], zoom: number): Frame | null {
  const sel = ids.filter((i) => page.objects[i]);
  if (!sel.length) return null;
  const single = sel.length === 1 && page.objects[sel[0]].type !== 'group' ? page.objects[sel[0]] : null;
  const box: Box = single ?? selectionBounds(page, sel)!;
  const rotation = single?.rotation ?? 0;
  // Linked copies take their size and angle from the main component.
  if (sel.length === 1 && page.objects[sel[0]].instanceOf) return { box: selectionBounds(page, sel)!, rotation: 0, single: null, handles: [] };
  if (single?.type === 'connector') {
    const [a, b] = connectorEnds(single);
    const bend = single.conn!.via ? bendPoint(a, b, single.conn!.via) : midpoint(single);
    return { box, rotation, single, handles: [{ id: 'bend', p: bend }, { id: 'start', p: a }, { id: 'end', p: b }] };
  }
  if (single && (single.type === 'line' || single.type === 'arrow') && single.points?.length === 2) {
    const c = center(single);
    const [a, b] = single.points.map(([u, v]) => rotate({ x: single.x + u * single.width, y: single.y + v * single.height }, c, rotation));
    return { box, rotation, single, handles: [{ id: 'start', p: a }, { id: 'end', p: b }] };
  }
  const c = center(box);
  const at = (u: Point) => rotate({ x: box.x + u.x * box.width, y: box.y + u.y * box.height }, c, rotation);
  const handles: Frame['handles'] = HANDLES.map((id) => ({ id, p: at(UNIT[id]) }));
  handles.push({ id: 'rotate', p: rotate({ x: c.x, y: box.y - ROTATE_OFFSET / zoom }, c, rotation) });
  return { box, rotation, single, handles };
}

function snapTargets(page: Page, exclude: Set<string>) {
  const xs: { v: number; b: Box }[] = [], ys: { v: number; b: Box }[] = [];
  const add = (id: string) => {
    if (exclude.has(id) || !page.objects[id]?.visible) return;
    const b = boundsOf(page, id);
    for (const f of [0, 0.5, 1]) {
      xs.push({ v: b.x + b.width * f, b });
      ys.push({ v: b.y + b.height * f, b });
    }
  };
  for (const id of page.order) {
    const o = page.objects[id];
    add(id);
    if (o?.type === 'frame') {
      o.children?.forEach(add);
      if (!exclude.has(id) && o.visible) for (const v of columnEdges(o)) xs.push({ v, b: o });
    }
  }
  for (const g of page.guides ?? []) (g.axis === 'x' ? xs : ys).push({ v: g.at, b: { x: g.at, y: g.at, width: 0, height: 0 } });
  return { xs, ys };
}

/** Returns the correction that aligns `box` to neighbours (smart guides) or else to the grid. */
export function snapBox(page: Page, box: Box, exclude: Set<string>, zoom: number): { dx: number; dy: number; guides: Guide[] } {
  const { prefs } = useEditor.getState();
  const guides: Guide[] = [];
  if (!prefs.snap) return { dx: 0, dy: 0, guides };
  const targets = snapTargets(page, exclude);
  const tol = 6 / zoom;
  const solve = (axis: 'x' | 'y') => {
    const size = axis === 'x' ? box.width : box.height;
    const own = [box[axis], box[axis] + size / 2, box[axis] + size];
    let best = tol, delta = 0, hit: { v: number; b: Box } | null = null;
    for (const t of axis === 'x' ? targets.xs : targets.ys)
      for (const o of own)
        if (Math.abs(t.v - o) < best) { best = Math.abs(t.v - o); delta = t.v - o; hit = t; }
    if (hit) {
      const cross = axis === 'x' ? 'y' : 'x';
      const len = axis === 'x' ? 'height' : 'width';
      guides.push({ axis, at: hit.v, from: Math.min(hit.b[cross], box[cross]), to: Math.max(hit.b[cross] + hit.b[len], box[cross] + box[len]) });
      return delta;
    }
    if (prefs.grid) {
      const d = Math.round(box[axis] / GRID) * GRID - box[axis];
      if (Math.abs(d) < tol) return d;
    }
    return 0;
  };
  return { dx: solve('x'), dy: solve('y'), guides };
}

/** The handle under the pointer; the rotate handle and fingers get a wider target. */
export function handleAt(world: Point): Handle | null {
  const { view, selection } = s();
  const page = s().page();
  const frame = selectionFrame(page, selection, view.zoom);
  if (!frame || selection.some((i) => page.objects[i]?.locked)) return null;
  const wide = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches ? 2 : 1;
  const h = [...frame.handles].reverse().find((x) => Math.hypot(x.p.x - world.x, x.p.y - world.y) * view.zoom <= (x.id === 'rotate' ? 13 : 8) * wide);
  return h?.id ?? null;
}

/** The frame new content at this point belongs to. */
export const parentOf = (at: Point): string | null => frameAt(s().page(), at);

const frameAt = (page: Page, p: Point, exclude: Set<string> = new Set()) =>
  [...page.order].reverse().find((id) => {
    const o = page.objects[id];
    return o.type === 'frame' && o.visible && !o.locked && !exclude.has(id) && hitObj(o, p, 0);
  }) ?? null;

/** After a move, objects belong to the frame their centre landed in. */
function adoptByFrames(page: Page, ids: string[]): Page {
  let next = page;
  for (const id of topLevel(page, ids)) {
    const o = next.objects[id];
    if (o.type === 'frame' || (o.parentId && next.objects[o.parentId].type !== 'frame')) continue;
    const to = frameAt(next, center(boundsOf(next, id)), new Set([id]));
    if (to !== o.parentId) next = cmd.reparent(next, id, to, (to ? next.objects[to].children! : next.order).length);
  }
  return next;
}

export interface Ptr { screen: Point; world: Point; shift: boolean; alt: boolean; pressure: number; button: number; stylus?: boolean; /** the eraser end of a pen */ erase?: boolean }
export interface Drag { move(p: Ptr): void; up(p: Ptr): void; cursor?: string }

const s = () => useEditor.getState();

function panDrag(start: Ptr): Drag {
  const v = s().view;
  return {
    cursor: 'grabbing',
    move: (p) => s().setView({ x: v.x - (p.screen.x - start.screen.x) / v.zoom, y: v.y - (p.screen.y - start.screen.y) / v.zoom }),
    up: () => {},
  };
}

function moveDrag(start: Ptr, duplicate: boolean): Drag {
  let ids = topLevel(s().page(), s().selection).filter((i) => !s().page().objects[i].locked);
  if (!ids.length) return { move: () => {}, up: () => {} };
  if (duplicate) {
    s().begin();
    const r = cmd.duplicate(s().page(), ids, 0);
    s().preview(() => r.page);
    ids = r.ids;
    s().select(ids);
  } else s().begin();
  const page = s().page();
  const from = selectionBounds(page, ids)!;
  const exclude = new Set(ids.flatMap((i) => [i, ...ancestors(page, i).map((a) => a.id)]));
  // Neighbours that equal spacing is measured against: siblings of what is being dragged.
  const siblings = page.objects[ids[0]].parentId ? page.objects[page.objects[ids[0]].parentId!].children! : page.order;
  const others = siblings.filter((i) => !exclude.has(i) && page.objects[i]?.visible && !page.objects[i].conn).map((i) => boundsOf(page, i));
  let moved = false;
  let delta = { x: 0, y: 0 };
  return {
    move: (p) => {
      let dx = p.world.x - start.world.x, dy = p.world.y - start.world.y;
      if (!moved && Math.hypot(dx, dy) * s().view.zoom < 3) return;
      moved = true;
      if (p.shift) Math.abs(dx) > Math.abs(dy) ? (dy = 0) : (dx = 0);
      const snap = snapBox(page, { ...from, x: from.x + dx, y: from.y + dy }, exclude, s().view.zoom);
      delta = { x: dx + snap.dx, y: dy + snap.dy };
      overlay.guides = snap.guides;
      // Equal spacing applies on an axis where nothing lined up by edge or centre.
      overlay.marks = [];
      if (useEditor.getState().prefs.snap) {
        const even = spacingSnap({ ...from, x: from.x + delta.x, y: from.y + delta.y }, others, 6 / s().view.zoom);
        const free = (axis: 'x' | 'y') => !snap.guides.some((g) => g.axis === axis);
        if (free('x')) delta.x += even.dx;
        if (free('y')) delta.y += even.dy;
        overlay.marks = even.marks.filter((m) => free(m.y1 === m.y2 ? 'x' : 'y'));
      }
      s().preview(() => cmd.move(page, ids, delta.x, delta.y));
    },
    up: () => {
      overlay.guides = [];
      overlay.marks = [];
      if (!moved && !duplicate) return s().cancel();
      if (moved) s().preview(() => adoptByFrames(cmd.move(page, ids, delta.x, delta.y), ids));
      s().end();
    },
  };
}

function handleDrag(handle: Handle, start: Ptr): Drag {
  s().begin();
  const page = s().page();
  const ids = topLevel(page, s().selection);
  const frame = selectionFrame(page, ids, s().view.zoom)!;
  const { box, rotation, single } = frame;
  const c = center(box);
  if (handle === 'bend' && single?.conn) {
    const [from, to] = connectorEnds(single);
    return {
      move: (p) => s().preview(() => cmd.patch(page, [single.id], () => ({
        conn: { ...single.conn!, via: { dx: p.world.x - (from.x + to.x) / 2, dy: p.world.y - (from.y + to.y) / 2 } },
      }))),
      up: () => s().end(),
    };
  }
  const done = () => { overlay.guides = []; s().end(); };

  if (handle === 'rotate') {
    const a0 = Math.atan2(start.world.y - c.y, start.world.x - c.x);
    return {
      cursor: 'grabbing', up: () => { overlay.angle = null; done(); },
      move: (p) => {
        let deg = ((Math.atan2(p.world.y - c.y, p.world.x - c.x) - a0) * 180) / Math.PI;
        if (p.shift) deg = Math.round((rotation + deg) / 15) * 15 - rotation;
        overlay.angle = Math.round((((rotation + deg) % 360) + 360) % 360);
        s().preview(() => cmd.rotateBy(page, ids, deg, c));
      },
    };
  }

  if ((handle === 'start' || handle === 'end') && single?.conn) {
    const key = handle === 'start' ? 'a' : 'b';
    return {
      up: () => { overlay.anchors = null; done(); },
      move: (p) => {
        const end = connEnd(page, p.world, single.conn![key === 'a' ? 'b' : 'a'].id);
        overlay.anchors = end.id ?? null;
        s().preview(() => cmd.patch(page, [single.id], (o) => ({ conn: { ...o.conn!, [key]: end } })));
      },
    };
  }

  if ((handle === 'start' || handle === 'end') && single) {
    const fixed = frame.handles.find((h) => h.id !== handle)!.p;
    return {
      up: done,
      move: (p) => {
        let q = p.world;
        if (p.shift) {
          const step = Math.PI / 12, ang = Math.round(Math.atan2(q.y - fixed.y, q.x - fixed.x) / step) * step;
          const len = Math.hypot(q.x - fixed.x, q.y - fixed.y);
          q = { x: fixed.x + Math.cos(ang) * len, y: fixed.y + Math.sin(ang) * len };
        }
        const [a, b] = handle === 'start' ? [q, fixed] : [fixed, q];
        s().preview(() => cmd.patch(page, [single.id], () => lineGeometry(a, b)));
      },
    };
  }

  const u = UNIT[handle];
  const anchor = { x: box.x + (1 - u.x) * box.width, y: box.y + (1 - u.y) * box.height };
  return {
    up: done,
    move: (p) => {
      let q = rotate(p.world, c, -rotation);
      if (!rotation && useEditor.getState().prefs.snap) {
        const snap = snapBox(page, { x: q.x, y: q.y, width: 0, height: 0 }, new Set(ids), s().view.zoom);
        overlay.guides = snap.guides;
        q = { x: q.x + snap.dx, y: q.y + snap.dy };
      }
      let w = u.x === 0.5 ? box.width : (q.x - anchor.x) * (u.x === 1 ? 1 : -1);
      let h = u.y === 0.5 ? box.height : (q.y - anchor.y) * (u.y === 1 ? 1 : -1);
      const locked = p.shift || single?.type === 'image' || single?.meta?.lockRatio === true;
      if (locked && u.x !== 0.5 && u.y !== 0.5 && box.width && box.height) {
        const k = Math.max(Math.abs(w) / box.width, Math.abs(h) / box.height);
        w = Math.sign(w || 1) * box.width * k;
        h = Math.sign(h || 1) * box.height * k;
      }
      const flipX = w < 0, flipY = h < 0;
      w = Math.max(1, Math.abs(w));
      h = Math.max(1, Math.abs(h));
      const x = u.x === 0.5 ? box.x : (u.x === 1) !== flipX ? anchor.x : anchor.x - w;
      const y = u.y === 0.5 ? box.y : (u.y === 1) !== flipY ? anchor.y : anchor.y - h;
      if (!single) return s().preview(() => cmd.scaleTo(page, ids, box, { x, y, width: w, height: h }));
      // Keep the anchor fixed on screen for rotated objects.
      const mid = rotate({ x: x + w / 2, y: y + h / 2 }, c, rotation);
      s().preview(() => cmd.patch(page, [single.id], (o) => ({
        x: mid.x - w / 2, y: mid.y - h / 2, width: w, height: h,
        points: o.points && (flipX || flipY) ? o.points.map(([a, b, pr]) => [flipX ? 1 - a : a, flipY ? 1 - b : b, pr ?? 0.5]) : o.points,
      })));
    },
  };
}

/** Topmost shape a connector can attach to. */
export function bindTarget(page: Page, p: Point, not?: string): string | null {
  const tol = 6 / s().view.zoom;
  const walk = (ids: string[]): string | null => {
    for (let i = ids.length - 1; i >= 0; i--) {
      const o = page.objects[ids[i]];
      if (!o?.visible || o.id === not) continue;
      const inner = o.children ? walk(o.children) : null;
      if (inner) return inner;
      // A connector attaches anywhere over a shape's box, filled or not.
      if (bindable(o) && hitObj({ ...o, fill: '#000' }, p, tol)) return o.id;
    }
    return null;
  };
  return walk(page.order);
}

/** A connector end at p: attached to the shape there, to a particular side if p is close to one. */
function connEnd(page: Page, p: Point, not?: string): ConnEnd {
  const id = bindTarget(page, p, not);
  if (!id) return { x: p.x, y: p.y };
  const near = SIDES.find((side) => {
    const a = anchor(page.objects[id], side).p;
    return Math.hypot(a.x - p.x, a.y - p.y) * s().view.zoom <= 10;
  });
  return { x: p.x, y: p.y, id, side: near ?? 'auto' };
}

function connectDrag(start: Ptr): Drag {
  s().begin();
  const page = s().page();
  const a = connEnd(page, start.world);
  const base = createObj('connector', { name: `Connector ${Object.values(page.objects).filter((o) => o.conn).length + 1}` });
  let made = false;
  return {
    move: (p) => {
      if (!made && Math.hypot(p.screen.x - start.screen.x, p.screen.y - start.screen.y) < 4) return;
      made = true;
      const b = connEnd(page, p.world, a.id);
      overlay.anchors = b.id ?? null;
      s().preview(() => cmd.addObj(page, { ...base, conn: { ...base.conn!, a, b } }));
    },
    up: () => {
      overlay.anchors = null;
      s().end();
      if (made) { s().setTool('select'); s().select([base.id]); }
    },
  };
}

function createDrag(tool: Tool, start: Ptr): Drag {
  s().begin();
  const page = s().page();
  const linear = tool === 'line' || tool === 'arrow';
  const parentId = tool === 'frame' ? null : frameAt(page, start.world);
  const sticky = tool === 'sticky';
  const type = sticky ? 'rect' : (tool as Obj['type']);
  const nth = Object.values(page.objects).filter((o) => o.type === type).length + 1;
  const base = createObj(type, { parentId });
  base.name = `${base.name} ${nth}`;
  if (sticky) Object.assign(base, { name: 'Sticky note', fill: '#fdeb9c', stroke: null, shadow: true, text: textStyle({ size: 18 }) });
  const origin = { ...start.world };
  if (s().prefs.snap) {
    const sn = snapBox(page, { ...origin, width: 0, height: 0 }, new Set(), s().view.zoom);
    origin.x += sn.dx;
    origin.y += sn.dy;
  }
  let made: Obj | null = null;
  const build = (end: Point, shift: boolean, alt: boolean): Obj => {
    let dx = end.x - origin.x, dy = end.y - origin.y;
    if (linear) {
      if (shift) Math.abs(dx) > Math.abs(dy) ? (dy = 0) : (dx = 0);
      return { ...base, ...lineGeometry(origin, { x: origin.x + dx, y: origin.y + dy }) };
    }
    if (shift) {
      const m = Math.max(Math.abs(dx), Math.abs(dy));
      dx = Math.sign(dx || 1) * m;
      dy = Math.sign(dy || 1) * m;
    }
    const a = alt ? { x: origin.x - dx, y: origin.y - dy } : origin;
    return { ...base, ...boxFromPoints([a, { x: origin.x + dx, y: origin.y + dy }]) };
  };
  return {
    move: (p) => {
      if (!made && Math.hypot(p.screen.x - start.screen.x, p.screen.y - start.screen.y) < 3) return;
      let end = p.world;
      const sn = snapBox(page, { ...end, width: 0, height: 0 }, new Set(), s().view.zoom);
      end = { x: end.x + sn.dx, y: end.y + sn.dy };
      overlay.guides = sn.guides;
      if (linear && s().prefs.vps?.length) end = snapPerspective(origin, p.world, s().prefs.vps!);
      if (linear && s().prefs.iso) end = snapIso(origin, p.world);
      made = build(end, p.shift, p.alt);
      s().preview(() => cmd.addObj(page, made!));
    },
    up: () => {
      overlay.guides = [];
      if (!made) {
        // A click drops a default-sized shape.
        const [w, h] = tool === 'frame' ? [390, 844] : linear ? [120, 0] : sticky ? [180, 180] : [120, 120];
        made = build({ x: origin.x + w, y: origin.y + h }, false, false);
        s().preview(() => cmd.addObj(page, made!));
      }
      if (tool === 'frame') { const id = made.id; s().preview(() => cmd.adoptInside(cmd.addObj(page, made!), id)); }
      s().end();
      s().select([made.id]);
      s().setTool('select');
      if (sticky) useEditor.setState({ editing: made });
    },
  };
}

/** Carries a ruler along under the pen. */
function rulerDrag(ruler: Obj, start: Ptr): Drag {
  s().begin();
  const page = s().page();
  return {
    move: (p) => s().preview(() => cmd.move(page, [ruler.id], p.world.x - start.world.x, p.world.y - start.world.y)),
    up: () => s().end(),
  };
}

function drawDrag(tool: 'pencil' | 'highlighter', start: Ptr): Drag {
  const held = rulerBody(start.world, s().page().order.map((i) => s().page().objects[i]), 14 / s().view.zoom);
  if (held) return rulerDrag(held, start);
  s().begin();
  const page = s().page();
  const { pen, view } = s();
  const marker = tool === 'highlighter';
  const brush = marker ? 'pen' : pen.brush;
  const ink = marker ? pen.markInk : pen.ink;
  // With "stay inside" on, the shape the stroke starts on holds the whole of it.
  const hit = s().prefs.lockShape ? hitTest(page, start.world, 0) : null;
  const under = hit && page.objects[hit].type !== 'frame' && page.objects[hit].type !== 'group' ? page.objects[hit] : null;
  const vps = s().prefs.vps;
  // Where a straight stroke must end, when a guide is on.
  const aim = s().prefs.iso ? snapIso : vps?.length ? (a: Point, b: Point) => snapPerspective(a, b, vps) : null;
  const base = createObj('path', {
    name: marker ? 'Highlight' : 'Stroke',
    brush: brush === 'pen' ? undefined : brush,
    opacity: (brush === 'marker' ? 0.75 : 1) * (marker ? 1 : pen.opacity ?? 1),
    parentId: under ? under.parentId : frameAt(page, start.world),
    clipTo: under ? under.clipTo ?? under.id : undefined,
    stroke: { color: marker ? ink?.[0] ?? pen.markColor ?? MARKS[0][1] : pen.color, width: marker ? Math.max(14, pen.width * 5) : brush === 'marker' ? pen.width * 3 : pen.width, dash: 'solid' },
    highlight: marker || undefined,
    ...((!marker && pen.nib) || ink ? { meta: {
      ...(!marker && pen.nib ? { nib: pen.nib } : {}),
      ...(ink ? { ink: { colors: ink, len: pen.inkSpread ?? 260, phase: inkPhase(start.world, pen.inkSpread ?? 260) } } : {}),
    } } : {}),
  });
  const rulers = page.order.map((i) => page.objects[i]).filter((o) => o.shape === 'ruler');
  const onRuler = (q: { x: number; y: number }) => ruled(q, rulers, 14 / view.zoom);
  const origin = onRuler(start.world);
  const pts: number[][] = [[origin.x, origin.y, start.pressure]];
  let last = start.world;
  const build = (list: number[][]): Obj => {
    const box = boxFromPoints(list.map(([x, y]) => ({ x, y })));
    return {
      ...base, ...box,
      points: list.map(([x, y, pr]) => [box.width ? (x - box.x) / box.width : 0, box.height ? (y - box.y) / box.height : 0, pr]),
    };
  };
  // Mirrored copies are ordinary strokes, so each can be edited on its own afterwards.
  const mode = pen.symmetry ?? 'off';
  const centre = pen.axis ?? { x: 0, y: 0 };
  const twins = mirrors([[start.world.x, start.world.y, 0.5]], mode, centre).map(() => uid());
  const show = (list: number[][]) => s().preview(() => mirrors(list, mode, centre).reduce(
    (next, copy, i) => cmd.addObj(next, { ...build(copy), id: twins[i] }), cmd.addObj(page, build(list))));
  show(pts);
  return {
    move: (p) => {
      // Stabiliser: the ink trails the pointer by the smoothing amount.
      const k = 1 - pen.smoothing * 0.75;
      const prev = last;
      last = { x: last.x + (p.world.x - last.x) * k, y: last.y + (p.world.y - last.y) * k };
      // Without a stylus, the brush thins as the pointer speeds up.
      let pressure = p.pressure;
      if (brush === 'brush' && !p.stylus) {
        const speed = Math.hypot(last.x - prev.x, last.y - prev.y) * view.zoom;
        pressure = (pts[pts.length - 1][2] * 2 + Math.max(0.15, Math.min(0.85, 0.85 - speed / 40))) / 3;
      }
      const put = onRuler(last);
      // Perspective drawing is by straight strokes, aimed at a vanishing point.
      if (aim) { const to = aim(origin, p.world); pts.splice(1, pts.length, [to.x, to.y, pressure]); }
      else pts.push([put.x, put.y, pressure]);
      show(pts);
    },
    up: (p) => {
      const end = aim ? aim(origin, p.world) : onRuler(p.world);
      pts.push([end.x, end.y, pts[pts.length - 1][2]]);
      // Variable-width brushes need their samples; uniform ones can be thinned.
      show(brush === 'brush' || brush === 'calligraphy' ? pts : simplify(pts, 0.4 / view.zoom));
      if (s().prefs.seamless) {
        const now = s().page(), stroke = now.objects[base.id], tile = stroke?.parentId ? now.objects[stroke.parentId] : null;
        if (tile) s().preview(() => wrapCopies(stroke, tile).reduce((next, copy) => cmd.addObj(next, copy), now));
        else toast('Draw inside a frame to make a repeating tile.');
      }
      s().end();
      if (!marker && s().prefs.scribbleErase && isScribble(pts.map(([x, y]) => ({ x, y })))) {
        const gone = scratchedOut(s().page(), pts.map(([x, y]) => ({ x, y })), [base.id, ...twins]);
        // A scribble over nothing is just a drawing.
        if (gone.length) return s().commit((p) => cmd.remove(p, [...gone, base.id, ...twins]));
      }
      if (marker || pen.assist === 'off' || mode !== 'off' || aim || s().prefs.seamless) return;
      const found = recognizeStroke(base.id);
      if (!found) return;
      // Auto converts as a second step, so one Undo returns the hand-drawn stroke.
      if (pen.assist === 'auto') { applyShape(found); s().select([]); } else useEditor.setState({ suggestion: found });
    },
  };
}

/** Outline an area; it is erased from, lifted out of, or all that is kept of what it covers. */
function cutDrag(start: Ptr): Drag {
  const shape = s().prefs.cutShape ?? 'free';
  const trail = [start.world];
  const area = (to: Point): Point[] => {
    if (shape === 'free') return trail;
    const a = start.world, x = Math.min(a.x, to.x), y = Math.min(a.y, to.y), w = Math.abs(to.x - a.x), h = Math.abs(to.y - a.y);
    if (shape === 'rect') return [{ x, y }, { x: x + w, y }, { x: x + w, y: y + h }, { x, y: y + h }];
    return Array.from({ length: 48 }, (_, i) => ({ x: x + w / 2 + (Math.cos((i / 48) * Math.PI * 2) * w) / 2, y: y + h / 2 + (Math.sin((i / 48) * Math.PI * 2) * h) / 2 }));
  };
  let made = area(start.world);
  return {
    move: (p) => { trail.push(p.world); made = area(p.world); overlay.lasso = made; overlay.draw(); },
    up: () => {
      overlay.lasso = [];
      overlay.draw();
      const box = boxFromPoints(made);
      if (box.width * s().view.zoom < 4 && box.height * s().view.zoom < 4) return;
      // What is selected, or else everything the outline reaches.
      const page = s().page();
      const ids = s().selection.length ? s().selection : page.order.filter((id) => intersects(box, boundsOf(page, id)));
      const out = cutArea(page, ids, made, s().prefs.cutMode ?? 'erase');
      if (out.page === page) return toast('Nothing there to cut.');
      s().commit(() => out.page);
      if (out.made.length) { s().setTool('select'); s().select(out.made); toast('Lifted out. Drag the piece where you want it.'); }
    },
  };
}

function eraseDrag(start: Ptr): Drag {
  s().begin();
  const page = s().page();
  if (s().prefs.erasePart) {
    let cut = page;
    // Everything but plain strokes is holed along the whole path rubbed so far.
    const trail: Point[] = [], holed = new Set<string>();
    const rubPart = (p: Point) => {
      overlay.rubber = p;
      trail.push(p);
      const radius = (s().prefs.eraserSize ?? 20) / 2 / s().view.zoom;
      for (const o of Object.values(cut.objects)) {
        // Linked copies follow their main component.
        if (o.locked || !o.visible || o.sourceId || o.type === 'group' || o.type === 'frame' || o.type === 'connector' || !hitObj(o, p, radius)) continue;
        const pieces = o.cuts ? null : eraseStroke(o, p, radius);
        if (!pieces) { holed.add(o.id); continue; }
        const list = o.parentId ? cut.objects[o.parentId].children! : cut.order;
        const at = list.indexOf(o.id);
        const swapped = [...list.slice(0, at), ...pieces.map((q) => q.id), ...list.slice(at + 1)];
        const objects = { ...cut.objects };
        delete objects[o.id];
        for (const q of pieces) objects[q.id] = q;
        if (o.parentId) objects[o.parentId] = { ...objects[o.parentId], children: swapped };
        cut = { ...cut, objects, order: o.parentId ? cut.order : swapped };
      }
      let shown = cut;
      for (const id of holed) {
        const o = cut.objects[id], made = o && addCut(o, trail, { radius });
        if (made) shown = { ...shown, objects: { ...shown.objects, [id]: made } };
      }
      s().preview(() => shown);
    };
    rubPart(start.world);
    return { move: (p) => rubPart(p.world), up: () => s().end() };
  }
  const gone = new Set<string>();
  const rub = (p: Point) => {
    overlay.rubber = p;
    const hit = hitTest(cmd.remove(page, [...gone]), p, (s().prefs.eraserSize ?? 20) / 2 / s().view.zoom);
    // The eraser removes whole objects, but never a frame by accident.
    if (hit && page.objects[hit].type !== 'frame') {
      gone.add(hit);
      s().preview(() => cmd.remove(page, [...gone]));
    }
  };
  rub(start.world);
  return { move: (p) => rub(p.world), up: () => s().end() };
}

function selectArea(start: Ptr, lasso: boolean): Drag {
  const before = start.shift ? s().selection : [];
  s().select(before);
  overlay.lasso = lasso ? [start.world] : [];
  return {
    move: (p) => {
      const page = s().page();
      const box = boxFromPoints([start.world, p.world]);
      if (lasso) overlay.lasso.push(p.world);
      else overlay.marquee = box;
      const inside = (id: string) => {
        const o = page.objects[id];
        if (!o.visible || o.locked) return false;
        const b = boundsOf(page, id);
        if (lasso) return corners(b).every((c) => inPolygon(c, overlay.lasso));
        // Frames are only picked when fully enclosed, so you can marquee inside them.
        return containsBox(box, b);
      };
      const found = page.order.flatMap((id) => {
        const o = page.objects[id];
        if (inside(id)) return [id];
        return o.type === 'frame' && o.visible && !o.locked ? (o.children ?? []).filter(inside) : [];
      });
      s().select([...new Set([...before, ...found])]);
      overlay.draw();
    },
    up: () => {
      overlay.marquee = null;
      overlay.lasso = [];
      overlay.draw();
    },
  };
}

export function textDraft(world: Point): Obj {
  const page = s().page();
  return createObj('text', {
    x: world.x, y: world.y - 13, width: 260, height: 26,
    parentId: frameAt(page, world), text: textStyle(),
  });
}

/** The ruler guide under the pointer, if any. */
export function guideAt(world: Point): number {
  const zoom = s().view.zoom;
  return (s().page().guides ?? []).findIndex((g) => Math.abs((g.axis === 'x' ? world.x : world.y) - g.at) * zoom <= 4);
}

/** Pulls a new guide from a ruler, or moves one; letting go over a ruler removes it. */
function guideDrag(axis: 'x' | 'y', index: number): Drag {
  s().begin();
  const page = s().page();
  const rest = (page.guides ?? []).filter((_, i) => i !== index);
  const place = (p: Ptr) => {
    const gone = (axis === 'x' ? p.screen.x : p.screen.y) <= RULER;
    const at = Math.round(axis === 'x' ? p.world.x : p.world.y);
    s().preview(() => ({ ...page, guides: gone ? rest : [...rest, { axis, at }] }));
  };
  return { cursor: axis === 'x' ? 'col-resize' : 'row-resize', move: place, up: (p) => { place(p); s().end(); } };
}

export function pointerDown(p: Ptr, spaceHeld: boolean): Drag | null {
  const { tool, view, selection, entered } = s();
  const page = s().page();
  if (p.button === 1 || spaceHeld || tool === 'pan') return panDrag(p);
  if (p.button !== 0) return null;
  if (s().prefs.rulers) {
    // The top ruler gives level guides, the left ruler upright ones.
    if (p.screen.y <= RULER && p.screen.x > RULER) return guideDrag('y', -1);
    if (p.screen.x <= RULER && p.screen.y > RULER) return guideDrag('x', -1);
  }
  const vps = s().prefs.vps;
  const grabbed = vps?.findIndex((v) => Math.hypot(v.x - p.world.x, v.y - p.world.y) * s().view.zoom < 12) ?? -1;
  if (grabbed >= 0) return { move: (q) => s().setPrefs({ vps: s().prefs.vps!.map((v, i) => (i === grabbed ? { x: q.world.x, y: q.world.y } : v)) }), up: () => {} };
  if (tool === 'pencil' || tool === 'highlighter') return drawDrag(tool, p);
  if (tool === 'paint') return paintDrag(p);
  if (tool === 'eraser') return eraseDrag(p);
  if (tool === 'cutter') return cutDrag(p);
  if (tool === 'bucket') {
    const next = fillAt(page, p.world, s().pen.color);
    if (next) s().commit(() => next);
    else toast('Click inside a shape, or inside a drawing whose ends meet.');
    return null;
  }
  if (tool === 'laser') {
    const point = (at: Point) => { overlay.laser.push({ ...at, t: performance.now() }); overlay.draw(); };
    point(p.world);
    return { move: (q) => point(q.world), up: () => {} };
  }
  if (tool === 'connector') return connectDrag(p);
  if (tool === 'pen') return penDown(p, parentOf);
  if (tool === 'select' && s().nodes) {
    const drag = nodeDown(p);
    if (drag) return drag;
  }
  if (tool === 'text') {
    useEditor.setState({ editing: textDraft(p.world), tool: 'select', selection: [] });
    return null;
  }
  if (tool !== 'select' && tool !== 'lasso') return createDrag(tool, p);
  if (tool === 'lasso') return selectArea(p, true);

  const frame = selectionFrame(page, selection, view.zoom);
  const handle = handleAt(p.world);
  if (handle) return handleDrag(handle, p);
  const guide = tool === 'select' ? guideAt(p.world) : -1;
  if (guide >= 0 && !hitTest(page, p.world, 4 / view.zoom, entered)) return guideDrag(page.guides![guide].axis, guide);
  const hit = hitTest(page, p.world, 4 / view.zoom, entered);
  // Dragging inside the current selection moves it, even over empty parts of a group.
  if (!hit && frame && selection.length > 1 && contains(frame.box, p.world)) return moveDrag(p, p.alt);
  if (!hit) {
    useEditor.setState({ entered: null });
    return selectArea(p, false);
  }
  if (p.shift) {
    s().select(selection.includes(hit) ? selection.filter((i) => i !== hit) : [...selection, hit]);
    return null;
  }
  // A selected frame is only dragged from its own surface; children stay directly selectable.
  if (!selection.includes(hit)) s().select([hit]);
  return moveDrag(p, p.alt);
}

export function doubleClick(world: Point) {
  if (s().nodes && nodeDoubleClick(world)) return;
  // Double-clicking a bend straightens the connector again.
  const only = s().selection.length === 1 ? s().page().objects[s().selection[0]] : undefined;
  if (only?.conn?.via) {
    const [a, b] = connectorEnds(only);
    const at = bendPoint(a, b, only.conn.via);
    if (Math.hypot(at.x - world.x, at.y - world.y) * s().view.zoom <= 8)
      return s().commit((p) => cmd.patch(p, [only.id], () => ({ conn: { ...only.conn!, via: undefined } })));
  }
  const { view, entered } = s();
  const page = s().page();
  const hit = hitTest(page, world, 4 / view.zoom, entered);
  if (!hit) return void useEditor.setState({ editing: textDraft(world), selection: [] });
  const o = page.objects[hit];
  if (o.type === 'group') {
    useEditor.setState({ entered: hit });
    const inner = hitTest(page, world, 4 / view.zoom, hit);
    if (inner) s().select([inner]);
  } else if (o.table) {
    const cell = cellAt(o, world);
    if (cell && !o.locked) useEditor.setState({ cell: { id: o.id, row: cell[0], col: cell[1] }, selection: [hit] });
  } else if (o.type === 'text') useEditor.setState({ editing: o, selection: [hit] });
  else if (o.type === 'vector' && editPath(o.id)) return;
  else editLabel(o);
}

/** What Enter does on the selected object: type in it, or open its cells. */
export function editObject(o: Obj) {
  if (o.locked) return;
  if (o.type === 'text') useEditor.setState({ editing: o, selection: [o.id] });
  else if (o.table) useEditor.setState({ cell: { id: o.id, row: 0, col: 0 }, selection: [o.id] });
  else editLabel(o);
}

/** Opens the on-canvas editor for the text inside a shape or on a connector. */
export function editLabel(o: Obj) {
  if (o.locked || !(bindable(o) || o.type === 'connector') || o.type === 'image' || o.type === 'text') return;
  const text = o.text ?? textStyle({ size: o.type === 'connector' ? 13 : 15, align: 'center' });
  useEditor.setState({ editing: { ...o, text }, selection: [o.id] });
}
