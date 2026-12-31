// Draws each sheet of a print job as one picture, marks included, so that printing and the PDF match.
import { renderCanvas, type Target } from '../export/exporter';
import { PLATES, plate, type PrintOptions, type Sheet } from '../model/print';

export type Inks = 'colour' | 'grey' | 'plates';
export interface Look { inks: Inks; mirror: boolean; background: boolean; labels: boolean }
export interface Job { target: Target; sheet: Sheet }

function recolour(ctx: CanvasRenderingContext2D, w: number, h: number, ink: number | null) {
  const image = ctx.getImageData(0, 0, w, h);
  const d = image.data;
  for (let i = 0; i < d.length; i += 4) {
    const v = ink === null ? 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2] : plate(d[i], d[i + 1], d[i + 2], ink);
    d[i] = d[i + 1] = d[i + 2] = v;
  }
  ctx.putImageData(image, 0, 0);
}

function marks(ctx: CanvasRenderingContext2D, s: Sheet, o: PrintOptions, px: number) {
  const { x, y, w, h } = s.at;
  const gap = o.bleed + 1, long = 5;
  const line = (x1: number, y1: number, x2: number, y2: number) => { ctx.moveTo(x1 * px, y1 * px); ctx.lineTo(x2 * px, y2 * px); };
  ctx.beginPath();
  for (const [cx, dx] of [[x, -1], [x + w, 1]])
    for (const [cy, dy] of [[y, -1], [y + h, 1]]) {
      line(cx + dx * gap, cy, cx + dx * (gap + long), cy);
      line(cx, cy + dy * gap, cx, cy + dy * (gap + long));
    }
  // registration targets, halfway along each side
  for (const [cx, cy] of [[x + w / 2, y - gap - 2.5], [x + w / 2, y + h + gap + 2.5], [x - gap - 2.5, y + h / 2], [x + w + gap + 2.5, y + h / 2]]) {
    line(cx - 2.5, cy, cx + 2.5, cy);
    line(cx, cy - 2.5, cx, cy + 2.5);
    ctx.moveTo((cx + 1.5) * px, cy * px);
    ctx.arc(cx * px, cy * px, 1.5 * px, 0, Math.PI * 2);
  }
  ctx.strokeStyle = '#000';
  ctx.lineWidth = Math.max(1, 0.15 * px);
  ctx.stroke();
}

/** The number of pictures a job makes: one per sheet, or one per ink plate. */
export const passes = (look: Look) => (look.inks === 'plates' ? PLATES.length : 1);

export async function drawSheet(job: Job, o: PrintOptions, look: Look, dpi: number, ink: number, label: string): Promise<HTMLCanvasElement> {
  const { target, sheet: s } = job;
  const px = dpi / 25.4;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(s.width * px);
  canvas.height = Math.round(s.height * px);
  const ctx = canvas.getContext('2d', { willReadFrequently: look.inks !== 'colour' })!;
  const mmPerPx = s.at.w / s.clip.width;
  const over = o.bleed / mmPerPx;
  const box = { x: s.clip.x - over, y: s.clip.y - over, width: s.clip.width + over * 2, height: s.clip.height + over * 2 };
  const art = await renderCanvas({ ...target, box }, (mmPerPx * px), look.background ? target.page.background ?? '#ffffff' : null);
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.save();
  if (look.mirror) { ctx.translate(canvas.width, 0); ctx.scale(-1, 1); }
  ctx.drawImage(art, (s.at.x - o.bleed) * px, (s.at.y - o.bleed) * px, (s.at.w + o.bleed * 2) * px, (s.at.h + o.bleed * 2) * px);
  ctx.restore();
  if (look.inks !== 'colour') recolour(ctx, canvas.width, canvas.height, look.inks === 'plates' ? ink : null);
  if (o.marks) marks(ctx, s, o, px);
  if (look.labels) {
    ctx.fillStyle = '#000';
    ctx.font = `${2.6 * px}px sans-serif`;
    ctx.fillText(look.inks === 'plates' ? `${label} · ${PLATES[ink]}` : label, s.at.x * px, (s.height - Math.max(2, o.margin / 2 - 1)) * px);
  }
  return canvas;
}
