import { center, pathPoints, shapeVertices } from '../model/geometry';
import type { Box, Obj, Page } from '../model/types';
import { arrowHead } from '../render/renderer';
import { layoutText, type Measure } from '../render/text';
import type { TextStyle } from '../model/types';

export const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const n = (v: number) => +v.toFixed(2);

export interface SvgOptions {
  box: Box;
  ids: string[];
  background: string | null;
  /** asset id -> data URL */
  images: Record<string, string>;
  measure: (t: TextStyle) => Measure;
}

export function toSvg(page: Page, opt: SvgOptions): string {
  const defs: string[] = [];
  const paint = (o: Obj, fill: boolean) => {
    const s = o.stroke;
    const stroke = s && s.width > 0
      ? ` stroke="${esc(s.color)}" stroke-width="${n(s.width)}" stroke-linecap="round" stroke-linejoin="round"` +
        (s.dash === 'dashed' ? ` stroke-dasharray="${s.width * 4} ${s.width * 3}"` : s.dash === 'dotted' ? ` stroke-dasharray="0.01 ${s.width * 2.5}"` : '')
      : '';
    return ` fill="${fill && o.fill ? esc(o.fill) : 'none'}"${stroke}`;
  };
  const rectAttrs = (o: Obj) =>
    `x="${n(o.x)}" y="${n(o.y)}" width="${n(o.width)}" height="${n(o.height)}"` +
    (o.radius ? ` rx="${n(Math.min(o.radius, o.width / 2, o.height / 2))}"` : '');
  const points = (p: { x: number; y: number }[]) => p.map((q) => `${n(q.x)},${n(q.y)}`).join(' ');

  const shape = (o: Obj): string => {
    switch (o.type) {
      case 'rect':
      case 'frame':
        return `<rect ${rectAttrs(o)}${paint(o, true)}/>`;
      case 'ellipse': {
        const c = center(o);
        return `<ellipse cx="${n(c.x)}" cy="${n(c.y)}" rx="${n(o.width / 2)}" ry="${n(o.height / 2)}"${paint(o, true)}/>`;
      }
      case 'polygon':
      case 'star':
        return `<polygon points="${points(shapeVertices(o))}"${paint(o, true)}/>`;
      case 'line':
      case 'arrow':
      case 'path': {
        const p = pathPoints(o);
        if (!p.length) return '';
        let d = `M${n(p[0].x)} ${n(p[0].y)}`;
        for (let i = 1; i < p.length - 1; i++)
          d += `Q${n(p[i].x)} ${n(p[i].y)} ${n((p[i].x + p[i + 1].x) / 2)} ${n((p[i].y + p[i + 1].y) / 2)}`;
        const last = p[p.length - 1];
        d += `L${n(last.x + (p.length === 1 ? 0.01 : 0))} ${n(last.y)}`;
        const blend = o.highlight ? ' style="mix-blend-mode:multiply"' : '';
        const head = o.type === 'arrow' ? `<polyline points="${points(arrowHead(o))}"${paint({ ...o, stroke: o.stroke && { ...o.stroke, dash: 'solid' } }, false)}/>` : '';
        return `<path d="${d}"${paint(o, false)}${blend}/>${head}`;
      }
      case 'image': {
        const href = o.assetId ? opt.images[o.assetId] : undefined;
        if (!href) return '';
        const c = center(o);
        const flip = o.flipX || o.flipY
          ? ` transform="translate(${n(c.x)} ${n(c.y)}) scale(${o.flipX ? -1 : 1} ${o.flipY ? -1 : 1}) translate(${n(-c.x)} ${n(-c.y)})"` : '';
        const clip = o.radius ? (defs.push(`<clipPath id="c-${esc(o.id)}"><rect ${rectAttrs(o)}/></clipPath>`), ` clip-path="url(#c-${esc(o.id)})"`) : '';
        const img = `<image x="${n(o.x)}" y="${n(o.y)}" width="${n(o.width)}" height="${n(o.height)}" preserveAspectRatio="none" href="${esc(href)}"${flip}/>`;
        return clip ? `<g${clip}>${img}</g>` : img;
      }
      case 'text': {
        const t = o.text!;
        const measure = opt.measure(t);
        const lh = t.size * t.lineHeight;
        const x = t.align === 'left' ? o.x : t.align === 'center' ? o.x + o.width / 2 : o.x + o.width;
        const anchor = t.align === 'left' ? 'start' : t.align === 'center' ? 'middle' : 'end';
        const spans = layoutText(t, o.width, measure)
          .map((l, i) => `<tspan x="${n(x)}" y="${n(o.y + lh * i + lh / 2)}">${esc(l)}</tspan>`).join('');
        return `<text font-family="${esc(`'${t.font}', sans-serif`)}" font-size="${t.size}" font-weight="${t.weight}"` +
          `${t.italic ? ' font-style="italic"' : ''}${t.underline ? ' text-decoration="underline"' : ''}` +
          `${t.letterSpacing ? ` letter-spacing="${t.letterSpacing}"` : ''} text-anchor="${anchor}" dominant-baseline="central" xml:space="preserve" fill="${esc(o.fill ?? '#000')}">${spans}</text>`;
      }
      default:
        return '';
    }
  };

  const node = (id: string): string => {
    const o = page.objects[id];
    if (!o || !o.visible) return '';
    const alpha = o.opacity < 1 ? ` opacity="${n(o.opacity)}"` : '';
    if (o.type === 'group') return `<g${alpha}>${(o.children ?? []).map(node).join('')}</g>`;
    const c = center(o);
    const turn = o.rotation ? ` transform="rotate(${n(o.rotation)} ${n(c.x)} ${n(c.y)})"` : '';
    let filter = '';
    if (o.shadow) {
      defs.push(`<filter id="s-${esc(o.id)}" x="-50%" y="-50%" width="200%" height="200%"><feDropShadow dx="0" dy="8" stdDeviation="12" flood-color="#10121e" flood-opacity=".22"/></filter>`);
      filter = ` filter="url(#s-${esc(o.id)})"`;
    }
    if (o.type === 'frame') {
      defs.push(`<clipPath id="f-${esc(o.id)}"><rect ${rectAttrs(o)}${turn}/></clipPath>`);
      return `<g${alpha}><g${turn}${filter}>${shape(o)}</g><g clip-path="url(#f-${esc(o.id)})">${(o.children ?? []).map(node).join('')}</g></g>`;
    }
    return `<g${alpha}${turn}${filter}>${shape(o)}</g>`;
  };

  const { box } = opt;
  const body = opt.ids.map(node).join('');
  const bg = opt.background ? `<rect x="${n(box.x)}" y="${n(box.y)}" width="${n(box.width)}" height="${n(box.height)}" fill="${esc(opt.background)}"/>` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${n(box.width)}" height="${n(box.height)}" viewBox="${n(box.x)} ${n(box.y)} ${n(box.width)} ${n(box.height)}">` +
    `${defs.length ? `<defs>${defs.join('')}</defs>` : ''}${bg}${body}</svg>`;
}
