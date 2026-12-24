import { center, intersects, pathPoints, rad, shapeVertices } from '../model/geometry';
import { boundsOf } from '../model/tree';
import type { Box, Obj, Page } from '../model/types';
import { cssFont, layoutText } from './text';

export interface RenderEnv {
  image(assetId: string): CanvasImageSource | null;
  /** object currently edited in the DOM, so it is not drawn twice */
  hidden?: string | null;
  /** world rectangle being drawn; objects outside are skipped */
  clip?: Box | null;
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

function drawShape(ctx: CanvasRenderingContext2D, o: Obj, env: RenderEnv) {
  if (o.type === 'text') {
    const t = o.text!;
    if (env.hidden === o.id) return;
    ctx.font = cssFont(t);
    ctx.fillStyle = o.fill ?? '#000';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    if ('letterSpacing' in ctx) ctx.letterSpacing = `${t.letterSpacing}px`;
    const measure = (s: string) => ctx.measureText(s).width;
    const lh = t.size * t.lineHeight;
    layoutText(t, o.width, measure).forEach((line, i) => {
      const w = measure(line);
      const x = t.align === 'left' ? o.x : t.align === 'center' ? o.x + (o.width - w) / 2 : o.x + o.width - w;
      const y = o.y + lh * i + lh / 2;
      ctx.fillText(line, x, y);
      if (t.underline) ctx.fillRect(x, y + t.size * 0.45, w, Math.max(1, t.size / 16));
    });
    return;
  }
  if (o.type === 'image') {
    const img = o.assetId ? env.image(o.assetId) : null;
    ctx.save();
    outline(ctx, o);
    ctx.clip();
    if (img) {
      ctx.translate(o.x + o.width / 2, o.y + o.height / 2);
      ctx.scale(o.flipX ? -1 : 1, o.flipY ? -1 : 1);
      ctx.drawImage(img, -o.width / 2, -o.height / 2, o.width, o.height);
    } else {
      ctx.fillStyle = '#8884';
      ctx.fillRect(o.x, o.y, o.width, o.height);
    }
    ctx.restore();
  }
  const s = o.stroke;
  if (o.type === 'line' || o.type === 'arrow' || o.type === 'path') {
    if (!s) return;
    if (o.highlight) ctx.globalCompositeOperation = 'multiply';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = s.color;
    ctx.lineWidth = s.width;
    ctx.setLineDash(dash(s.dash, s.width));
    strokePath(ctx, o);
    ctx.stroke();
    if (o.type === 'arrow') {
      ctx.setLineDash([]);
      ctx.beginPath();
      arrowHead(o).forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
      ctx.stroke();
    }
    return;
  }
  outline(ctx, o);
  if (o.fill && o.type !== 'image') { ctx.fillStyle = o.fill; ctx.fill(); }
  if (s && s.width > 0) {
    ctx.shadowColor = 'transparent';
    ctx.strokeStyle = s.color;
    ctx.lineWidth = s.width;
    ctx.lineCap = 'round';
    ctx.setLineDash(dash(s.dash, s.width));
    ctx.stroke();
  }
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
  if (o.type === 'group') {
    for (const c of o.children ?? []) drawObj(ctx, page, c, env);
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
    o.type === 'line' || o.type === 'arrow' || o.type === 'path' || o.type === 'text' || o.type === 'image') {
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
