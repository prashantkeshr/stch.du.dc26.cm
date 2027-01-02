import { wrapped } from '../model/textWrap';
import { cutPath, cutRadius } from '../model/cuts';
import { clipBase } from '../model/sketch';
import { connectorPath, headShape, midpoint } from '../model/connect';
import { center, pathPoints, pressurePoints, shapeVertices } from '../model/geometry';
import { nibPath, type Nib } from '../model/nib';
import { strokeLayers, strokeOutline } from '../model/stroke';
import { inkGradient, inkOf } from '../model/gradientInk';
import { vectorPath } from '../model/vector';
import { regionShapes, ringPath } from '../model/regions';
import { shapePath } from '../model/shapes';
import { gradientLine, radialRadius } from '../model/gradient';
import { PAPER_INK, PAPER_STYLES, patternSvg, PATTERNS } from '../model/patterns';
import { filterCss } from '../model/image';
import { curvePoints, glyphsAlong, outlineOf } from '../model/textpath';
import { roughPath } from '../model/rough';
import { cellBoxes } from '../model/table';
import type { Box, Obj, Page } from '../model/types';
import { arrowHead } from '../render/renderer';
import { justifySpace, valignOffset, LABEL_INK, labelBlocks, columnWidth, placeLines, layoutText, linePieces, type Measure } from '../render/text';
import type { TextStyle } from '../model/types';

export const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const n = (v: number) => +v.toFixed(2);

export interface SvgOptions {
  box: Box;
  ids: string[];
  background: string | null;
  /** asset id -> data URL */
  images: Record<string, string>;
  /** @font-face rules for fonts the user added */
  fontCss?: string;
  measure: (t: TextStyle) => Measure;
}

const isClosed = (o: Obj) => !!o.shape || ['rect', 'frame', 'ellipse', 'polygon', 'star', 'vector'].includes(o.type);

export function toSvg(page: Page, opt: SvgOptions): string {
  const defs: string[] = [];
  const paint = (o: Obj, fill: boolean) => {
    const s = o.stroke;
    const stroke = s && s.width > 0
      ? ` stroke="${esc(s.color)}" stroke-width="${n(s.width)}" stroke-linecap="${s.cap ?? 'round'}" stroke-linejoin="${s.join ?? 'round'}"` +
        (s.dash === 'dashed' ? ` stroke-dasharray="${s.width * 4} ${s.width * 3}"` : s.dash === 'dotted' ? ` stroke-dasharray="0.01 ${s.width * 2.5}"` : '')
      : '';
    let value = fill && o.fill ? esc(o.fill) : 'none';
    if (fill && o.gradient) {
      const id = `g-${esc(o.id)}`;
      const stops = o.gradient.stops.map((st) => `<stop offset="${n(st.at)}" stop-color="${esc(st.color)}"/>`).join('');
      if (o.gradient.type === 'radial')
        defs.push(`<radialGradient id="${id}" gradientUnits="userSpaceOnUse" cx="${n(o.x + o.width / 2)}" cy="${n(o.y + o.height / 2)}" r="${n(radialRadius(o))}">${stops}</radialGradient>`);
      else {
        const [a, b] = gradientLine(o, o.gradient.angle);
        defs.push(`<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${n(a.x)}" y1="${n(a.y)}" x2="${n(b.x)}" y2="${n(b.y)}">${stops}</linearGradient>`);
      }
      value = `url(#${id})`;
    }
    return ` fill="${value}"${stroke}`;
  };
  /** The same outline again, filled with the repeating marks. */
  const patterned = (o: Obj, markup: string) => {
    if (!o.pattern || !PATTERNS[o.pattern.kind] || !isClosed(o)) return '';
    const id = `x-${esc(o.id)}`;
    defs.push(patternSvg(id, PATTERNS[o.pattern.kind], esc(o.pattern.color), o.pattern.scale, n(o.x), n(o.y)));
    return markup.replace(/ (fill|stroke)(-[a-z]+)?="[^"]*"/g, '').replace(/\/>$/, ` fill="url(#${id})"/>`);
  };
  const rectAttrs = (o: Obj) =>
    `x="${n(o.x)}" y="${n(o.y)}" width="${n(o.width)}" height="${n(o.height)}"` +
    (o.radius ? ` rx="${n(Math.min(o.radius, o.width / 2, o.height / 2))}"` : '');
  const points = (p: { x: number; y: number }[]) => p.map((q) => `${n(q.x)},${n(q.y)}`).join(' ');

  const textSvg = (t: TextStyle, x0: number, y0: number, width: number, color: string) => {
    const lh = t.size * t.lineHeight, cw = columnWidth(t, width), measure = opt.measure(t);
    const anchor = t.align === 'center' ? 'middle' : t.align === 'right' ? 'end' : 'start';
    const placed = placeLines(t, width, measure);
    let marks = '';
    const spans = placed.map((line, row) => {
      const y = y0 + line.top + lh / 2;
      const room = line.width ?? cw;
      const x = t.align === 'center' ? x0 + room / 2 : t.align === 'right' ? x0 + room : x0;
      const extra = justifySpace(t, placed, row, room, t.align === 'justify' ? measure(line.text) : 0);
      const at = `x="${n(x + line.left)}" y="${n(y)}"${extra ? ` word-spacing="${n(extra)}"` : ''}`;
      if (!t.runs) return `<tspan ${at}>${esc(line.text)}</tspan>`;
      const pieces = linePieces(t, line);
      const wide = pieces.map((p) => opt.measure(p.style)(p.text));
      const total = wide.reduce((a, b) => a + b, 0);
      let left = line.left + (t.align === 'center' ? x0 + (room - total) / 2 : t.align === 'right' ? x0 + room - total : x0);
      return pieces.map((p, k) => {
        const s = p.style;
        if (p.bg) marks += `<rect x="${n(left)}" y="${n(y - t.size * 0.6)}" width="${n(wide[k])}" height="${n(t.size * 1.2)}" fill="${esc(p.bg)}"/>`;
        left += wide[k];
        const fill = p.color ?? (p.link ? '#2f4fe0' : '');
        const span = `<tspan ${k ? '' : at}${p.script ? ` baseline-shift="${p.script === 'sup' ? 'super' : 'sub'}"` : ''} font-size="${n(s.size)}" font-family="${esc(`'${s.font}', sans-serif`)}" font-weight="${s.weight}" font-style="${s.italic ? 'italic' : 'normal'}" text-decoration="${s.underline ? 'underline' : 'none'}"${fill ? ` fill="${esc(fill)}"` : ''}>${esc(p.text)}</tspan>`;
        return p.link && /^(https?:|mailto:)/i.test(p.link) ? `<a href="${esc(p.link)}">${span}</a>` : span;
      }).join('');
    }).join('');
    const effects = (t.outline?.width ? ` stroke="${esc(t.outline.color)}" stroke-width="${n(t.outline.width * 2)}" stroke-linejoin="round" paint-order="stroke"` : '') +
      (t.glow ? ` style="filter:drop-shadow(0 0 ${n(Math.max(3, t.size / 4))}px ${esc(t.glow)})"` : '');
    return `${marks}<text font-family="${esc(`'${t.font}', sans-serif`)}" font-size="${t.size}" font-weight="${t.weight}"` +
      `${t.italic ? ' font-style="italic"' : ''}${t.underline ? ' text-decoration="underline"' : ''}` +
      `${t.letterSpacing ? ` letter-spacing="${t.letterSpacing}"` : ''} text-anchor="${anchor}" dominant-baseline="central" xml:space="preserve"${effects} fill="${esc(color)}">${spans}</text>`;
  };
  const curvedText = (o: Obj) => {
    const t = o.text!, chars = [...t.content.replace(/\n/g, ' ')], measure = opt.measure(t);
    return glyphsAlong(curvePoints(o), chars.map((c) => measure(c) + t.letterSpacing)).map((g, i) =>
      `<text font-family="${esc(`'${t.font}', sans-serif`)}" font-size="${t.size}" font-weight="${t.weight}"${t.italic ? ' font-style="italic"' : ''} text-anchor="middle" fill="${esc(o.fill ?? '#000')}" transform="translate(${n(g.x)} ${n(g.y)}) rotate(${n((g.angle * 180) / Math.PI)})">${esc(chars[i])}</text>`).join('');
  };

  const label = (o: Obj) => {
    if (!o.text?.content || o.table || o.type === 'text' || o.type === 'connector') return '';
    const { blocks, rules } = labelBlocks(o, opt.measure(o.text));
    const ink = o.text.color ?? LABEL_INK;
    const lines = o.stroke ? rules.map((y) => `<line x1="${n(o.x)}" y1="${n(y)}" x2="${n(o.x + o.width)}" y2="${n(y)}" stroke="${esc(o.stroke!.color)}" stroke-width="${o.stroke!.width}"/>`).join('') : '';
    return lines + blocks.map((b) => textSvg(b.style, b.x, b.y, b.width, ink)).join('');
  };

  const tableSvg = (o: Obj) => {
    const t = o.text!;
    const cells = cellBoxes(o);
    const box = (c: { x: number; y: number; width: number; height: number }) => `x="${n(c.x)}" y="${n(c.y)}" width="${n(c.width)}" height="${n(c.height)}"`;
    return `<rect ${rectAttrs(o)}${paint(o, true)}/>` + cells.map((c) => {
      const head = o.table!.header && !c.row;
      const style = { ...t, content: c.content, runs: undefined, weight: head ? 700 : t.weight };
      const height = layoutText(style, c.width - 12, opt.measure(style)).length * t.size * t.lineHeight;
      return `<rect ${box(c)} fill="${head ? 'rgba(47,79,224,.08)' : 'none'}"${o.stroke ? ` stroke="${esc(o.stroke.color)}" stroke-width="${n(o.stroke.width)}"` : ''}/>` +
        (c.content ? textSvg(style, c.x + 6, c.y + Math.max(2, (c.height - height) / 2), c.width - 12, t.color ?? LABEL_INK) : '');
    }).join('');
  };

  /** Fill as usual, outline as a wobble. */
  const sketched = (o: Obj): string | null => {
    if (!o.rough || o.shape || o.table || !o.stroke?.width || o.type === 'path') return null;
    const line = outlineOf({ ...o, rotation: 0 });
    if (!line) return null;
    const solid = o.type === 'line' || o.type === 'arrow' ? '' : plainShape({ ...o, stroke: null });
    const head = o.type === 'arrow' ? `<polyline points="${points(arrowHead(o))}"${paint(o, false)}/>` : '';
    return `${solid}<path d="${roughPath(line, o.id)}"${paint(o, false)}/>${head}`;
  };

  const shape = (o: Obj): string => {
    if (o.table) return tableSvg(o);
    const plain = plainShape(o);
    return dressed(o, sketched(o) ?? plain, plain) + patterned(o, plain);
  };

  /** Second fill, inner shadow and lines that sit inside, outside or behind. */
  const dressed = (o: Obj, drawn: string, plain: string): string => {
    const s = o.stroke && o.stroke.width > 0 ? o.stroke : null;
    if (!isClosed(o) || !(o.fill2 || o.innerShadow || s?.align || o.stroke2?.width)) return drawn;
    const bare = plain.replace(/ (fill|stroke)(-[a-z]+)?="[^"]*"/g, '').replace(/ fill-rule="[^"]*"/g, '');
    const paintedWith = (attrs: string) => bare.replace(/\/>$/, `${attrs}/>`);
    const id = esc(o.id);
    const big = `M${n(o.x - 4000)} ${n(o.y - 4000)}h${n(o.width + 8000)}v${n(o.height + 8000)}h${n(-o.width - 8000)}z`;
    if (s?.align || o.stroke2) defs.push(`<clipPath id="k-${id}">${bare}</clipPath>`);
    const stroke = (line: NonNullable<Obj['stroke']>, width: number) => ` fill="none" stroke="${esc(line.color)}" stroke-width="${n(width)}" stroke-linejoin="${line.join ?? 'round'}"${line.cap ? ` stroke-linecap="${line.cap}"` : ''}` +
      (line.dash === 'dashed' ? ` stroke-dasharray="${line.width * 4} ${line.width * 3}"` : line.dash === 'dotted' ? ` stroke-dasharray="0.01 ${line.width * 2.5}" stroke-linecap="round"` : '');
    const outsideOnly = (markup: string) => {
      defs.push(`<mask id="o-${id}" maskUnits="userSpaceOnUse" x="${n(o.x - 4000)}" y="${n(o.y - 4000)}" width="${n(o.width + 8000)}" height="${n(o.height + 8000)}"><path d="${big}" fill="#fff"/>${paintedWith(' fill="#000"')}</mask>`);
      return `<g mask="url(#o-${id})">${markup}</g>`;
    };
    let behind = '', over = '';
    if (o.stroke2?.width) {
      const past = !s ? 0 : s.align === 'outside' ? s.width : s.align === 'inside' ? 0 : s.width / 2;
      behind = paintedWith(stroke(o.stroke2, (o.stroke2.width + past) * 2));
    }
    if (o.fill2) over += paintedWith(` fill="${esc(o.fill2)}"`);
    if (o.innerShadow) {
      defs.push(`<filter id="i-${id}" x="-20%" y="-20%" width="140%" height="140%"><feFlood flood-color="#10121e" flood-opacity=".45"/><feComposite in2="SourceAlpha" operator="out"/><feGaussianBlur stdDeviation="7"/><feOffset dy="4"/><feComposite in2="SourceAlpha" operator="in"/></filter>`);
      over += paintedWith(` fill="#000" filter="url(#i-${id})"`);
    }
    // The main line goes back on top of whatever was laid over the fill.
    const main = s ? paintedWith(stroke(s, s.align ? s.width * 2 : s.width)) : '';
    const placed = !s?.align ? main : s.align === 'inside' ? `<g clip-path="url(#k-${id})">${main}</g>` : outsideOnly(main);
    const base = s ? drawn.replace(/ stroke(-[a-z]+)?="[^"]*"/g, '') : drawn;
    return `${behind}${base}${over}${placed}`;
  };

  const plainShape = (o: Obj): string => {
    if (o.shape) {
      const c = center(o);
      const flip = o.flipX || o.flipY ? ` transform="translate(${n(c.x)} ${n(c.y)}) scale(${o.flipX ? -1 : 1} ${o.flipY ? -1 : 1}) translate(${n(-c.x)} ${n(-c.y)})"` : '';
      return `<path d="${shapePath(o.shape, o.x, o.y, o.width, o.height)}"${flip}${paint(o, true)}/>`;
    }
    switch (o.type) {
      case 'rect':
      case 'frame': {
        if (!o.corners) return `<rect ${rectAttrs(o)}${paint(o, true)}/>`;
        const [a, b, c, d] = o.corners.map((r) => n(Math.min(r, o.width / 2, o.height / 2)));
        const x = n(o.x), y = n(o.y), x2 = n(o.x + o.width), y2 = n(o.y + o.height);
        return `<path d="M${n(o.x + +a)} ${y}H${n(o.x + o.width - +b)}A${b} ${b} 0 0 1 ${x2} ${n(o.y + +b)}V${n(o.y + o.height - +c)}A${c} ${c} 0 0 1 ${n(o.x + o.width - +c)} ${y2}H${n(o.x + +d)}A${d} ${d} 0 0 1 ${x} ${n(o.y + o.height - +d)}V${n(o.y + +a)}A${a} ${a} 0 0 1 ${n(o.x + +a)} ${y}Z"${paint(o, true)}/>`;
      }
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
        const ink = o.type === 'path' ? inkOf(o) : null;
        if (ink && o.stroke) {
          const pad = o.stroke.width * 3, g = inkGradient(ink, pressurePoints(o)[0], { x: o.x - pad, y: o.y - pad, width: o.width + pad * 2, height: o.height + pad * 2 });
          const id = `ink-${esc(o.id)}`;
          defs.push(`<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${n(g.x0)}" y1="${n(g.y0)}" x2="${n(g.x1)}" y2="${n(g.y1)}">${g.stops.map(([at, c]) => `<stop offset="${+at.toFixed(4)}" stop-color="${c}"/>`).join('')}</linearGradient>`);
          o = { ...o, stroke: { ...o.stroke, color: `url(#${id})` } };
        }
        if (o.type === 'path' && o.stroke && o.meta?.nib) return `<path d="${nibPath(pressurePoints(o), o.stroke.width, o.meta.nib as Nib)}" fill="${esc(o.stroke.color)}"/>`;
        const filled = o.type === 'path' && o.stroke ? strokeOutline(pressurePoints(o), o.stroke.width, o.brush) : null;
        if (filled) return `<polygon points="${points(filled)}" fill="${esc(o.stroke!.color)}"/>`;
        let d = `M${n(p[0].x)} ${n(p[0].y)}`;
        for (let i = 1; i < p.length - 1; i++)
          d += `Q${n(p[i].x)} ${n(p[i].y)} ${n((p[i].x + p[i + 1].x) / 2)} ${n((p[i].y + p[i + 1].y) / 2)}`;
        const last = p[p.length - 1];
        d += `L${n(last.x + (p.length === 1 ? 0.01 : 0))} ${n(last.y)}`;
        const layers = o.type === 'path' && o.stroke ? strokeLayers(o.brush, o.stroke.width) : null;
        if (layers) return layers.map((l) => `<path d="${d}" fill="none" stroke="${esc(l.color ?? o.stroke!.color)}" stroke-width="${n(l.width)}" stroke-opacity="${l.alpha}" stroke-linecap="round" stroke-linejoin="round"${l.dash ? ` stroke-dasharray="${l.dash.map(n).join(' ')}"` : ''}${l.dx || l.dy ? ` transform="translate(${n(l.dx)} ${n(l.dy)})"` : ''}/>`).join('');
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
        const css = filterCss(o.adjust);
        const look = css ? ` style="filter:${css}"` : '';
        const k = o.crop;
        // A cropped picture is a viewport onto the unit square the whole image fills.
        const img = k
          ? `<g${flip}><svg x="${n(o.x)}" y="${n(o.y)}" width="${n(o.width)}" height="${n(o.height)}" viewBox="${n(k.x)} ${n(k.y)} ${n(k.w)} ${n(k.h)}" preserveAspectRatio="none"><image width="1" height="1" preserveAspectRatio="none" href="${esc(href)}"${look}/></svg></g>`
          : `<image x="${n(o.x)}" y="${n(o.y)}" width="${n(o.width)}" height="${n(o.height)}" preserveAspectRatio="none" href="${esc(href)}"${flip}${look}/>`;
        return clip ? `<g${clip}>${img}</g>` : img;
      }
      case 'text':
        return o.curve ? curvedText(o) : textSvg(o.text!, o.x, o.y + valignOffset(o.text!, o.height, placeLines(o.text!, o.width, opt.measure(o.text!)).reduce((h, l) => Math.max(h, l.top + o.text!.size * o.text!.lineHeight), 0)), o.width, o.fill ?? '#000');
      case 'vector': {
        const d = vectorPath(o);
        const whole = `<path d="${d}" fill-rule="evenodd"${paint(o, true)}/>`;
        if (!o.regions) return whole;
        const areas = regionShapes(o).map((r) => `<path d="${ringPath(r.ring)}" fill="${esc(r.fill)}"/>`).join('');
        return `${whole}${areas}<path d="${d}" fill-rule="evenodd"${paint({ ...o, fill: null, gradient: undefined }, true)}/>`;
      }
      case 'connector': {
        const s = o.stroke;
        if (!s || !o.conn) return '';
        const p = pathPoints(o);
        const solid = { ...o, stroke: { ...s, dash: 'solid' as const } };
        const heads = ([[o.conn.startHead, p[0], p[1]], [o.conn.endHead, p[p.length - 1], p[p.length - 2]]] as const).map(([kind, tip, from]) => {
          const head = tip && from ? headShape(tip, from, kind, s.width) : null;
          if (!head) return '';
          const fill = head.paint === 'ink' ? esc(s.color) : head.paint === 'paper' ? '#ffffff' : 'none';
          return `<path d="${head.d}"${paint(solid, false).replace('fill="none"', `fill="${fill}"`)}/>`;
        }).join('');
        let text = '';
        if (o.text?.content) {
          const t = { ...o.text, align: 'center' as const };
          const m = midpoint(o), lines = t.content.split('\n');
          const w = Math.max(...lines.map(opt.measure(t))) + 10, h = lines.length * t.size * t.lineHeight;
          text = `<rect x="${n(m.x - w / 2)}" y="${n(m.y - h / 2)}" width="${n(w)}" height="${n(h)}" fill="#ffffff"/>` +
            textSvg(t, m.x - w / 2, m.y - h / 2, w, t.color ?? LABEL_INK);
        }
        return `<path d="${connectorPath(o)}"${paint(o, false)}/>${heads}${text}`;
      }
      default:
        return '';
    }
  };

  /** Each cut becomes a mask: white stays, black goes. */
  const holed = (o: Obj, drawn: string) => (o.cuts ?? []).reduce((inner, cut, i) => {
    const id = `c-${esc(o.id)}-${i}`, pts = cutPath(o, cut), c = center(o);
    const d = pts.map((p, k) => `${k ? 'L' : 'M'}${n(p.x)} ${n(p.y)}`).join('') + (pts.length === 1 ? 'h.01' : '');
    const at = `x="${n(o.x - 4000)}" y="${n(o.y - 4000)}" width="${n(o.width + 8000)}" height="${n(o.height + 8000)}"`;
    const turned = o.rotation ? ` transform="rotate(${n(o.rotation)} ${n(c.x)} ${n(c.y)})"` : '';
    const hole = cut.r ? `<path d="${d}" fill="none" stroke="#000" stroke-width="${n(cutRadius(o, cut) * 2)}" stroke-linecap="round" stroke-linejoin="round"${turned}/>`
      : `<path d="${d}Z" fill="${cut.keep ? '#fff' : '#000'}"${turned}/>`;
    defs.push(`<mask id="${id}" maskUnits="userSpaceOnUse" ${at}>${cut.keep ? '' : `<rect ${at} fill="#fff"/>`}${hole}</mask>`);
    return `<g mask="url(#${id})">${inner}</g>`;
  }, drawn);

  const node = (id: string): string => {
    if (!page.objects[id]?.visible) return '';
    const o = wrapped(page, page.objects[id]);
    const blend = o.blend ? ` style="mix-blend-mode:${o.blend}"` : '';
    let soft = '';
    if (o.blur) {
      defs.push(`<filter id="b-${esc(o.id)}" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="${n(o.blur)}"/></filter>`);
      soft = ` filter="url(#b-${esc(o.id)})"`;
    }
    const alpha = (o.opacity < 1 ? ` opacity="${n(o.opacity)}"` : '') + blend;
    if (o.type === 'group') {
      const [first, ...rest] = o.children ?? [];
      const clipper = o.mask && first ? page.objects[first] : undefined;
      if (clipper) {
        const turnBy = clipper.rotation ? ` transform="rotate(${n(clipper.rotation)} ${n(center(clipper).x)} ${n(center(clipper).y)})"` : '';
        defs.push(`<clipPath id="m-${esc(o.id)}">${shape(clipper).replace('/>', `${turnBy}/>`)}</clipPath>`);
        return `<g${alpha}${soft}><g clip-path="url(#m-${esc(o.id)})">${rest.map(node).join('')}</g></g>`;
      }
      return `<g${alpha}${soft}>${(o.children ?? []).map(node).join('')}</g>`;
    }
    const c = center(o);
    const turn = o.rotation ? ` transform="rotate(${n(o.rotation)} ${n(c.x)} ${n(c.y)})"` : '';
    let filter = soft;
    if (o.shadow) {
      const fall = o.shadowStyle ?? { x: 0, y: 8, blur: 24, color: '#10121e38' };
      defs.push(`<filter id="s-${esc(o.id)}" x="-100%" y="-100%" width="300%" height="300%"><feDropShadow dx="${n(fall.x)}" dy="${n(fall.y)}" stdDeviation="${n(fall.blur / 2)}" flood-color="${esc(fall.color)}"/></filter>`);
      filter = ` filter="url(#s-${esc(o.id)})"`;
    }
    if (o.type === 'frame') {
      defs.push(`<clipPath id="f-${esc(o.id)}"><rect ${rectAttrs(o)}${turn}/></clipPath>`);
      return `<g${alpha}><g${turn}${filter}>${shape(o)}</g><g clip-path="url(#f-${esc(o.id)})">${(o.children ?? []).map(node).join('')}</g></g>`;
    }
    const drawn = holed(o, `<g${alpha}${turn}${filter}>${shape(o)}${label(o)}</g>`);
    const base = clipBase(page, o);
    let shown = drawn;
    if (base && !base.clipTo) {
      const at = `x="${n(base.x - 4000)}" y="${n(base.y - 4000)}" width="${n(base.width + 8000)}" height="${n(base.height + 8000)}"`;
      defs.push(`<mask id="k-${esc(o.id)}" maskUnits="userSpaceOnUse" ${at} style="mask-type:alpha">${node(base.id)}</mask>`);
      shown = `<g mask="url(#k-${esc(o.id)})">${drawn}</g>`;
    }
    return o.url ? `<a href="${esc(o.url)}" target="_blank" rel="noopener noreferrer">${shown}</a>` : shown;
  };

  const { box } = opt;
  if (opt.fontCss) defs.push(`<style>${opt.fontCss}</style>`);
  const body = opt.ids.map(node).join('');
  const bg = opt.background ? `<rect x="${n(box.x)}" y="${n(box.y)}" width="${n(box.width)}" height="${n(box.height)}" fill="${esc(opt.background)}"/>` : '';
  let ruling = '';
  if (opt.background && page.paper && PAPER_STYLES[page.paper]) {
    defs.push(patternSvg('paper', PAPER_STYLES[page.paper], PAPER_INK, 1));
    ruling = `<rect x="${n(box.x)}" y="${n(box.y)}" width="${n(box.width)}" height="${n(box.height)}" fill="url(#paper)"/>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${n(box.width)}" height="${n(box.height)}" viewBox="${n(box.x)} ${n(box.y)} ${n(box.width)} ${n(box.height)}">` +
    `${defs.length ? `<defs>${defs.join('')}</defs>` : ''}${bg}${ruling}${body}</svg>`;
}
