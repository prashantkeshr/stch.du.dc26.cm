// What a developer would write to build the selected object.
import type { Obj } from '../model/types';

const px = (n: number) => `${Math.round(n * 100) / 100}px`;

export function cssFor(o: Obj): string {
  const lines = [`width: ${px(o.width)};`, `height: ${px(o.height)};`];
  if (o.type === 'ellipse') lines.push('border-radius: 50%;');
  else if (o.radius) lines.push(`border-radius: ${px(o.radius)};`);
  if (o.gradient) {
    const stops = o.gradient.stops.map((s) => `${s.color} ${Math.round(s.at * 100)}%`).join(', ');
    lines.push(`background: ${o.gradient.type === 'radial' ? `radial-gradient(circle, ${stops})` : `linear-gradient(${o.gradient.angle + 90}deg, ${stops})`};`);
  } else if (o.fill) lines.push(o.type === 'text' ? `color: ${o.fill};` : `background: ${o.fill};`);
  if (o.stroke?.width) lines.push(`border: ${px(o.stroke.width)} ${o.stroke.dash} ${o.stroke.color};`);
  if (o.shadow) lines.push('box-shadow: 0 8px 24px rgba(16, 18, 30, 0.22);');
  if (o.opacity < 1) lines.push(`opacity: ${Math.round(o.opacity * 100) / 100};`);
  if (o.rotation) lines.push(`transform: rotate(${Math.round(o.rotation * 100) / 100}deg);`);
  if (o.blur) lines.push(`filter: blur(${px(o.blur)});`);
  if (o.blend) lines.push(`mix-blend-mode: ${o.blend};`);
  const t = o.text;
  if (t && (t.content || o.type === 'text')) {
    lines.push(`font-family: '${t.font.replace(/'/g, '')}', sans-serif;`, `font-size: ${px(t.size)};`, `font-weight: ${t.weight};`, `line-height: ${t.lineHeight};`, `text-align: ${t.align};`);
    if (t.italic) lines.push('font-style: italic;');
    if (t.underline) lines.push('text-decoration: underline;');
    if (t.letterSpacing) lines.push(`letter-spacing: ${px(t.letterSpacing)};`);
    if (t.color && o.type !== 'text') lines.push(`color: ${t.color};`);
  }
  return lines.join('\n');
}
