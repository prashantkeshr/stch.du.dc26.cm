// Frames as one self-contained HTML file: boxes and text as CSS, other shapes as inline SVG, links as anchors.
import { withDescendants } from '../model/tree';
import type { Obj, Page } from '../model/types';
import { DURATION, keyframeCss, STAGGER } from '../model/motion';
import { esc } from './svg';

const n = (v: number) => +v.toFixed(2);

function box(o: Obj, origin: Obj): string {
  return `left:${n(o.x - origin.x)}px;top:${n(o.y - origin.y)}px;width:${n(o.width)}px;height:${n(o.height)}px` +
    (o.rotation ? `;transform:rotate(${n(o.rotation)}deg)` : '') + (o.opacity < 1 ? `;opacity:${n(o.opacity)}` : '');
}

const CSS_SHAPES = ['rect', 'ellipse', 'text'];
const simple = (o: Obj) => CSS_SHAPES.includes(o.type) && !o.shape && !o.curve && !o.table && !o.rough && !o.text?.runs && !o.gradient && !o.blur && !o.blend;

/** `svg` draws one object as SVG for anything CSS cannot express. */
export function toHtml(page: Page, frameIds: string[], svg: (o: Obj) => string): string {
  const frames = frameIds.map((id) => page.objects[id]).filter(Boolean);
  const sections = frames.map((f) => {
    let step = 0;
    const parts = withDescendants(page, [f.id]).slice(1).filter((o) => o.visible && o.type !== 'group').map((o) => {
      let inner = '', style = box(o, f);
      // Entrances follow one another in layer order.
      if (o.anim) style += `;animation:m-${o.anim} ${DURATION}ms ease-out ${(STAGGER * ++step) / 1000}s both`;
      if (!simple(o)) inner = svg(o);
      else {
        if (o.type !== 'text') {
          style += `;background:${o.fill ?? 'transparent'};border-radius:${o.type === 'ellipse' ? '50%' : `${o.radius ?? 0}px`}`;
          if (o.stroke?.width) style += `;border:${o.stroke.width}px ${o.stroke.dash} ${o.stroke.color}`;
          if (o.shadow) style += ';box-shadow:0 8px 24px rgba(16,18,30,.22)';
        }
        const t = o.text;
        if (t?.content) {
          const color = o.type === 'text' ? o.fill ?? '#000' : t.color ?? '#1c1d21';
          style += `;color:${color};font:${t.italic ? 'italic ' : ''}${t.weight} ${t.size}px/${t.lineHeight} '${t.font}',sans-serif;text-align:${t.align}`;
          if (o.type !== 'text') style += `;display:flex;flex-direction:column;justify-content:center`;
          inner = `<span>${esc(t.content)}</span>`;
        }
      }
      const target = o.link && frames.some((x) => x.id === o.link) ? o.link : null;
      if (target) return `<a href="#f-${esc(target)}" style="${esc(style)}">${inner}</a>`;
      return o.url ? `<a href="${esc(o.url)}" target="_blank" rel="noopener noreferrer" style="${esc(style)}">${inner}</a>` : `<div style="${esc(style)}">${inner}</div>`;
    }).join('\n');
    const bg = `width:${n(f.width)}px;height:${n(f.height)}px;background:${f.fill ?? 'transparent'}` +
      (f.transition ? `;animation:m-${f.transition} ${DURATION}ms ease-out both` : '');
    return `<section id="f-${esc(f.id)}" aria-label="${esc(f.name)}" style="${esc(bg)}">\n${parts}\n</section>`;
  }).join('\n');
  const prototype = frames.some((f) => withDescendants(page, [f.id]).some((o) => o.link));
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(page.name)}</title>
<style>
body{margin:0;padding:24px;background:#e9e9ee;display:flex;flex-direction:column;align-items:center;gap:24px}
section{position:relative;overflow:hidden;flex:none}
section>*{position:absolute;box-sizing:border-box;white-space:pre-wrap;text-decoration:none;color:inherit}
section svg{display:block;overflow:visible;width:100%;height:100%}
${keyframeCss()}
@media (prefers-reduced-motion:reduce){section,section>*{animation:none!important}}
${prototype ? 'section{display:none}section:target,body:not(:has(section:target))>section:first-of-type{display:block}' : ''}
</style>
</head>
<body>
${sections}
</body>
</html>
`;
}
