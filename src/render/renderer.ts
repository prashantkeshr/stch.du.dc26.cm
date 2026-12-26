import { nibPath, type Nib } from '../model/nib';
import { connectorPath, headShape, midpoint } from '../model/connect';
import { center, intersects, pathPoints, pressurePoints, rad, shapeVertices } from '../model/geometry';
import { strokeLayers, strokeOutline } from '../model/stroke';
import { vectorPath } from '../model/vector';
import { shapePath } from '../model/shapes';
import { gradientLine, radialRadius } from '../model/gradient';
import { canvasPattern, PAPER_INK, PAPER_STYLES, PATTERNS } from '../model/patterns';
import { filterCss } from '../model/image';
import { curvePoints, glyphsAlong, outlineOf } from '../model/textpath';
import { detail, readable } from './detail';
import { roughPath } from '../model/rough';
import { cellBoxes } from '../model/table';
import { boundsOf } from '../model/tree';
import type { Box, Obj, Page, TextStyle } from '../model/types';
import { cssFont, LABEL_INK, labelBlocks, columnWidth, placeLines, linePieces, textHeight } from './text';

export interface RenderEnv {
  image(assetId: string): CanvasImageSource | null;
  /** object currently edited in the DOM, so it is not drawn twice */
  hidden?: string | null;
  /** world rectangle being drawn; objects outside are skipped */
  clip?: Box | null;
  /** editor canvas only: allows fine detail to be skipped when zoomed far out */
  zoom?: number;
}

const dash = (kind: string, w: number) => (kind === 'dashed' ? [w * 4, w * 3] : kind === 'dotted' ? [0.01, w * 2.5] : []);

function outline(ctx: CanvasRenderingContext2D, o: Obj) {
  ctx.beginPath();
  if (o.type === 'ellipse') {
    ctx.ellipse(o.x + o.width / 2, o.y + o.height / 2, o.width / 2, o.height / 2, 0, 0, Math.PI * 2);
  } else if (o.type === 'polygon' || o.type === 'star') {
    shapeVertices(o).forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
    ctx.closePath();
  } else {
    ctx.roundRect(o.x, o.y, o.width, o.height, Math.min(o.radius ?? 0, o.width / 2, o.height / 2));
  }
}

/** Smooth quadratic path through the midpoints of a stroke. */
function strokePath(ctx: CanvasRenderingContext2D, o: Obj) {
  const p = pathPoints(o);
  ctx.beginPath();
  if (!p.length) return;
  ctx.moveTo(p[0].x, p[0].y);
  if (p.length === 1) { ctx.lineTo(p[0].x + 0.01, p[0].y); return; }
  for (let i = 1; i < p.length - 1; i++)
    ctx.quadraticCurveTo(p[i].x, p[i].y, (p[i].x + p[i + 1].x) / 2, (p[i].y + p[i + 1].y) / 2);
  ctx.lineTo(p[p.length - 1].x, p[p.length - 1].y);
}

export function arrowHead(o: Obj): { x: number; y: number }[] {
  const p = pathPoints(o);
  if (p.length < 2) return [];
  const a = p[p.length - 2], b = p[p.length - 1];
  const ang = Math.atan2(b.y - a.y, b.x - a.x);
  const len = 8 + (o.stroke?.width ?? 2) * 2.5;
  return [ang + 2.6, ang - 2.6]
    .map((t) => ({ x: b.x + Math.cos(t) * len, y: b.y + Math.sin(t) * len }))
    .reduce<{ x: number; y: number }[]>((out, q, i) => (i ? [...out, q] : [q, b]), []);
}

export function drawText(ctx: CanvasRenderingContext2D, t: TextStyle, x0: number, y0: number, width: number, color: string) {
  ctx.font = cssFont(t);
  ctx.fillStyle = color;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  if ('letterSpacing' in ctx) ctx.letterSpacing = `${t.letterSpacing}px`;
  const measure = (s: string) => ctx.measureText(s).width;
  const lh = t.size * t.lineHeight, cw = columnWidth(t, width);
  placeLines(t, width, measure).forEach((line) => {
    const pieces = linePieces(t, line).map((p) => {
      ctx.font = cssFont(p.style);
      return { ...p, width: measure(p.text) };
    });
    const w = pieces.reduce((s, p) => s + p.width, 0);
    let x = line.left + (t.align === 'left' ? x0 : t.align === 'center' ? x0 + (cw - w) / 2 : x0 + cw - w);
    const y = y0 + line.top + lh / 2;
    for (const p of pieces) {
      const dy = p.script === 'sup' ? -t.size * 0.3 : p.script === 'sub' ? t.size * 0.25 : 0;
      ctx.font = cssFont(p.style);
      if (p.bg) {
        ctx.fillStyle = p.bg;
        ctx.fillRect(x, y - t.size * 0.6, p.width, t.size * 1.2);
      }
      ctx.fillStyle = p.color ?? (p.link ? '#2f4fe0' : color);
      ctx.fillText(p.text, x, y + dy);
      if (p.style.underline) ctx.fillRect(x, y + dy + p.style.size * 0.45, p.width, Math.max(1, t.size / 16));
      x += p.width;
    }
    ctx.font = cssFont(t);
  });
}

function drawCurved(ctx: CanvasRenderingContext2D, o: Obj) {
  const t = o.text!, chars = [...t.content.replace(/\n/g, ' ')];
  ctx.font = cssFont(t);
  ctx.fillStyle = o.fill ?? '#000';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  glyphsAlong(curvePoints(o), chars.map((c) => ctx.measureText(c).width + t.letterSpacing)).forEach((g, i) => {
    ctx.save();
    ctx.translate(g.x, g.y);
    ctx.rotate(g.angle);
    ctx.fillText(chars[i], 0, 0);
    ctx.restore();
  });
}

/** Text written inside (or beside) a shape. */
function drawLabel(ctx: CanvasRenderingContext2D, o: Obj, env: RenderEnv) {
  const t = o.text;
  if (!t?.content || env.hidden === o.id || !readable(t.size, env.zoom)) return;
  ctx.shadowColor = 'transparent';
  const { blocks, rules } = labelBlocks(o);
  if (rules.length && o.stroke) {
    ctx.strokeStyle = o.stroke.color;
    ctx.lineWidth = o.stroke.width;
    ctx.setLineDash([]);
    ctx.beginPath();
    for (const y of rules) { ctx.moveTo(o.x, y); ctx.lineTo(o.x + o.width, y); }
    ctx.stroke();
  }
  for (const b of blocks) drawText(ctx, b.style, b.x, b.y, b.width, t.color ?? LABEL_INK);
}

function drawConnector(ctx: CanvasRenderingContext2D, o: Obj, env: RenderEnv) {
  const s = o.stroke;
  if (!s || !o.conn) return;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = s.color;
  ctx.lineWidth = s.width;
  ctx.setLineDash(dash(s.dash, s.width));
  ctx.stroke(new Path2D(connectorPath(o)));
  ctx.setLineDash([]);
  const p = pathPoints(o);
  for (const [kind, tip, from] of [[o.conn.startHead, p[0], p[1]], [o.conn.endHead, p[p.length - 1], p[p.length - 2]]] as const) {
    const head = tip && from ? headShape(tip, from, kind, s.width) : null;
    if (!head) continue;
    const path = new Path2D(head.d);
    if (head.paint !== 'none') { ctx.fillStyle = head.paint === 'ink' ? s.color : '#ffffff'; ctx.fill(path); }
    ctx.stroke(path);
  }
  if (o.text?.content && env.hidden !== o.id) {
    const t = { ...o.text, align: 'center' as const };
    ctx.font = cssFont(t);
    const lines = t.content.split('\n');
    const w = Math.max(...lines.map((l) => ctx.measureText(l).width)) + 10;
    const h = lines.length * t.size * t.lineHeight;
    const m = midpoint(o);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(m.x - w / 2, m.y - h / 2, w, h);
    drawText(ctx, t, m.x - w / 2, m.y - h / 2, w, t.color ?? LABEL_INK);
  }
}

/** The object's gradient if it has one, otherwise its flat fill. */
function fillOf(ctx: CanvasRenderingContext2D, o: Obj): string | CanvasGradient | null {
  const g = o.gradient;
  if (!g) return o.fill;
  let paint: CanvasGradient;
  if (g.type === 'radial') {
    const x = o.x + o.width / 2, y = o.y + o.height / 2;
    paint = ctx.createRadialGradient(x, y, 0, x, y, radialRadius(o));
  } else {
    const [a, b] = gradientLine(o, g.angle);
    paint = ctx.createLinearGradient(a.x, a.y, b.x, b.y);
  }
  for (const stop of g.stops) paint.addColorStop(stop.at, stop.color);
  return paint;
}

/** Repeating marks over the fill, inside the given path or the current one. */
function marks(ctx: CanvasRenderingContext2D, o: Obj, path?: Path2D, rule: CanvasFillRule = 'nonzero') {
  if (!o.pattern || !PATTERNS[o.pattern.kind]) return;
  const paint = canvasPattern(ctx, PATTERNS[o.pattern.kind], o.pattern.color, o.pattern.scale, o.x, o.y);
  if (!paint) return;
  ctx.fillStyle = paint;
  if (path) ctx.fill(path, rule);
  else ctx.fill(rule);
}

/** The page's ruling across the given area, in canvas units. */
export function drawPaper(ctx: CanvasRenderingContext2D, page: Page, box: Box) {
  const style = page.paper && PAPER_STYLES[page.paper];
  const paint = style && canvasPattern(ctx, style, PAPER_INK, 1);
  if (!paint) return;
  ctx.save();
  ctx.globalAlpha = 0.6;
  ctx.fillStyle = paint;
  ctx.fillRect(box.x, box.y, box.width, box.height);
  ctx.restore();
}

/** The wobbly outline of a hand-drawn object, or null if it has a plain one. */
function sketched(o: Obj, zoom: number | undefined): Path2D | null {
  if (!o.rough || o.shape || !o.stroke?.width || !detail(o, zoom)) return null;
  // Objects never change in place, so the outline is worked out once per version.
  let path = wobbles.get(o);
  if (path === undefined) {
    const line = outlineOf({ ...o, rotation: 0 });
    wobbles.set(o, (path = line ? new Path2D(roughPath(line, o.id)) : null));
  }
  return path;
}
const wobbles = new WeakMap<Obj, Path2D | null>();

/** Grid lines, header shading and the words of a table. */
function drawTable(ctx: CanvasRenderingContext2D, o: Obj, env: RenderEnv) {
  const t = o.text!;
  const cells = cellBoxes(o);
  ctx.shadowColor = 'transparent';
  if (o.table!.header) {
    ctx.fillStyle = 'rgba(47,79,224,.08)';
    for (const c of cells) if (!c.row) ctx.fillRect(c.x, c.y, c.width, c.height);
  }
  if (o.stroke?.width) {
    ctx.strokeStyle = o.stroke.color;
    ctx.lineWidth = o.stroke.width;
    ctx.setLineDash([]);
    for (const c of cells) ctx.strokeRect(c.x, c.y, c.width, c.height);
  }
  for (const c of cells) {
    if (!c.content || env.hidden === `${o.id}:${c.row}:${c.col}`) continue;
    const style = { ...t, content: c.content, runs: undefined, weight: o.table!.header && !c.row ? 700 : t.weight };
    ctx.save();
    ctx.beginPath();
    ctx.rect(c.x, c.y, c.width, c.height);
    ctx.clip();
    const height = textHeight(style, c.width - 12);
    drawText(ctx, style, c.x + 6, c.y + Math.max(2, (c.height - height) / 2), c.width - 12, t.color ?? LABEL_INK);
    ctx.restore();
  }
}

function drawShape(ctx: CanvasRenderingContext2D, o: Obj, env: RenderEnv) {
  if (o.type === 'text') {
    if (env.hidden !== o.id && o.curve) return drawCurved(ctx, o);
    if (env.hidden !== o.id) drawText(ctx, o.text!, o.x, o.y, o.width, o.fill ?? '#000');
    return;
  }
  if (o.type === 'connector') return drawConnector(ctx, o, env);
  if (o.type === 'vector' || o.shape) {
    const path = new Path2D(o.shape ? shapePath(o.shape, o.x, o.y, o.width, o.height) : vectorPath(o));
    const paint = fillOf(ctx, o);
    if (paint) { ctx.fillStyle = paint; ctx.fill(path, o.shape ? 'nonzero' : 'evenodd'); }
    marks(ctx, o, path, o.shape ? 'nonzero' : 'evenodd');
    if (o.stroke && o.stroke.width > 0) {
      ctx.shadowColor = 'transparent';
      ctx.strokeStyle = o.stroke.color;
      ctx.lineWidth = o.stroke.width;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.setLineDash(dash(o.stroke.dash, o.stroke.width));
      ctx.stroke(path);
    }
    return drawLabel(ctx, o, env);
  }
  if (o.type === 'image') {
    const img = o.assetId ? env.image(o.assetId) : null;
    ctx.save();
    outline(ctx, o);
    ctx.clip();
    if (img) {
      ctx.translate(o.x + o.width / 2, o.y + o.height / 2);
      ctx.scale(o.flipX ? -1 : 1, o.flipY ? -1 : 1);
      const css = filterCss(o.adjust);
      if (css) ctx.filter = ctx.filter === 'none' ? css : `${ctx.filter} ${css}`;
      const k = o.crop, src = img as { width: number; height: number };
      if (k) ctx.drawImage(img, k.x * src.width, k.y * src.height, k.w * src.width, k.h * src.height, -o.width / 2, -o.height / 2, o.width, o.height);
      else ctx.drawImage(img, -o.width / 2, -o.height / 2, o.width, o.height);
    } else {
      ctx.fillStyle = '#8884';
      ctx.fillRect(o.x, o.y, o.width, o.height);
    }
    ctx.restore();
  }
  const s = o.stroke;
  if (o.type === 'line' || o.type === 'arrow' || o.type === 'path') {
    if (!s) return;
    if (o.type === 'path' && o.meta?.nib) {
      ctx.fillStyle = s.color;
      ctx.fill(new Path2D(nibPath(pressurePoints(o), s.width, o.meta.nib as Nib)));
      return;
    }
    const outlinePts = o.type === 'path' ? strokeOutline(pressurePoints(o), s.width, o.brush) : null;
    if (outlinePts) {
      ctx.fillStyle = s.color;
      ctx.beginPath();
      outlinePts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
      ctx.fill();
      return;
    }
    const layers = o.type === 'path' ? strokeLayers(o.brush, s.width) : null;
    if (layers) {
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (const l of layers) {
        ctx.save();
        ctx.globalAlpha *= l.alpha;
        ctx.translate(l.dx, l.dy);
        ctx.strokeStyle = l.color ?? s.color;
        ctx.lineWidth = l.width;
        ctx.setLineDash(l.dash ?? []);
        strokePath(ctx, o);
        ctx.stroke();
        ctx.restore();
      }
      return;
    }
    const wobbly = o.type !== 'path' ? sketched(o, env.zoom) : null;
    if (o.highlight) ctx.globalCompositeOperation = 'multiply';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = s.color;
    ctx.lineWidth = s.width;
    ctx.setLineDash(dash(s.dash, s.width));
    if (wobbly) ctx.stroke(wobbly);
    else {
      strokePath(ctx, o);
      ctx.stroke();
    }
    if (o.type === 'arrow') {
      ctx.setLineDash([]);
      ctx.beginPath();
      arrowHead(o).forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
      ctx.stroke();
    }
    return;
  }
  outline(ctx, o);
  const paint = o.type === 'image' ? null : fillOf(ctx, o);
  if (paint) { ctx.fillStyle = paint; ctx.fill(); }
  if (o.type !== 'image') marks(ctx, o);
  if (s && s.width > 0) {
    ctx.shadowColor = 'transparent';
    ctx.strokeStyle = s.color;
    ctx.lineWidth = s.width;
    ctx.lineCap = 'round';
    ctx.setLineDash(dash(s.dash, s.width));
    const wobbly = sketched(o, env.zoom);
    if (wobbly) ctx.stroke(wobbly);
    else ctx.stroke();
  }
  if (o.table) return drawTable(ctx, o, env);
  drawLabel(ctx, o, env);
}

/** An object's outline in page coordinates, for masking. */
function clipPath(o: Obj): Path2D {
  let path: Path2D;
  if (o.shape) path = new Path2D(shapePath(o.shape, o.x, o.y, o.width, o.height));
  else if (o.type === 'vector') path = new Path2D(vectorPath(o));
  else {
    path = new Path2D();
    if (o.type === 'ellipse') path.ellipse(o.x + o.width / 2, o.y + o.height / 2, o.width / 2, o.height / 2, 0, 0, Math.PI * 2);
    else if (o.type === 'polygon' || o.type === 'star') { shapeVertices(o).forEach((p, i) => (i ? path.lineTo(p.x, p.y) : path.moveTo(p.x, p.y))); path.closePath(); }
    else path.roundRect(o.x, o.y, o.width, o.height, Math.min(o.radius ?? 0, o.width / 2, o.height / 2));
  }
  if (!o.rotation) return path;
  const c = center(o);
  const turned = new Path2D();
  turned.addPath(path, new DOMMatrix().translate(c.x, c.y).rotate(o.rotation).translate(-c.x, -c.y));
  return turned;
}

export function drawObj(ctx: CanvasRenderingContext2D, page: Page, id: string, env: RenderEnv) {
  const o = page.objects[id];
  if (!o || !o.visible) return;
  // Frames clip their children, so their own box is enough for culling.
  if (env.clip) {
    const b = boundsOf(page, id);
    const pad = (o.stroke?.width ?? 0) + (o.shadow ? 40 : 4);
    if (!intersects(env.clip, { x: b.x - pad, y: b.y - pad, width: b.width + pad * 2, height: b.height + pad * 2 })) return;
  }
  ctx.save();
  ctx.globalAlpha *= o.opacity;
  if (o.blend) ctx.globalCompositeOperation = o.blend;
  if (o.blur) ctx.filter = `blur(${o.blur * ctx.getTransform().a}px)`;
  if (o.type === 'group') {
    let children = o.children ?? [];
    const clipper = o.mask ? page.objects[children[0]] : undefined;
    if (clipper) {
      ctx.clip(clipPath(clipper), 'evenodd');
      children = children.slice(1);
    }
    for (const c of children) drawObj(ctx, page, c, env);
    ctx.restore();
    return;
  }
  if (o.rotation) {
    const c = center(o);
    ctx.translate(c.x, c.y);
    ctx.rotate(rad(o.rotation));
    ctx.translate(-c.x, -c.y);
  }
  if (o.shadow) {
    ctx.shadowColor = 'rgba(16,18,30,.22)';
    ctx.shadowBlur = 24 * ctx.getTransform().a;
    ctx.shadowOffsetY = 8 * ctx.getTransform().a;
  }
  if (o.type === 'frame') {
    drawShape(ctx, o, env);
    ctx.shadowColor = 'transparent';
    outline(ctx, o);
    ctx.clip();
    // Children are stored in world coordinates, so undo the frame's own rotation before drawing them.
    if (o.rotation) {
      const c = center(o);
      ctx.translate(c.x, c.y);
      ctx.rotate(-rad(o.rotation));
      ctx.translate(-c.x, -c.y);
    }
    for (const c of o.children ?? []) drawObj(ctx, page, c, env);
  } else if (o.type === 'rect' || o.type === 'ellipse' || o.type === 'polygon' || o.type === 'star' ||
    o.type === 'line' || o.type === 'arrow' || o.type === 'path' || o.type === 'text' || o.type === 'image' ||
    o.type === 'connector' || o.type === 'vector') {
    drawShape(ctx, o, env);
  } else {
    ctx.strokeStyle = '#d0782a';
    ctx.setLineDash([6, 4]);
    ctx.strokeRect(o.x, o.y, o.width, o.height);
    ctx.fillStyle = '#d0782a';
    ctx.font = '13px sans-serif';
    ctx.fillText(`Unsupported object: ${o.type}`, o.x + 6, o.y + 18);
  }
  ctx.restore();
}

export function drawPage(ctx: CanvasRenderingContext2D, page: Page, env: RenderEnv) {
  for (const id of page.order) drawObj(ctx, page, id, env);
}
