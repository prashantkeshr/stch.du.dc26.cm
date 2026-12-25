// The pointer says what a drag will do: stretch along this edge, move, turn, draw or erase.
import type { Tool } from '../store/editor';
import type { Handle } from './interaction';

const svg = (body: string, x: number, y: number, fallback: string) =>
  `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`)}") ${x} ${y}, ${fallback}`;

const outlined = (d: string) => `<path d="${d}" stroke="#fff" stroke-width="4"/><path d="${d}" stroke="#15161a" stroke-width="1.8"/>`;

export const ROTATE = svg(outlined('M19 12a7 7 0 1 1-2.1-5M17 3v4h-4'), 12, 12, 'grab');
const PENCIL = svg(outlined('M3 21l1-4L16 5a2.1 2.1 0 0 1 3 3L7 20z'), 3, 21, 'crosshair');
const MARKER = svg(outlined('M4 20h5l10-10-5-5L4 15z'), 4, 20, 'crosshair');

/** Which way the handle points, in degrees from "up". */
const BEARING: Partial<Record<Handle, number>> = { n: 0, ne: 45, e: 90, se: 135, s: 180, sw: 225, w: 270, nw: 315 };
const RESIZE = ['ns-resize', 'nesw-resize', 'ew-resize', 'nwse-resize'];

export function handleCursor(handle: Handle, rotation: number): string {
  if (handle === 'rotate') return ROTATE;
  const at = BEARING[handle];
  if (at === undefined) return 'grab';
  return RESIZE[Math.round((((at + rotation) % 180) + 180) / 45) % 4];
}

export function toolCursor(tool: Tool): string {
  if (tool === 'pan') return 'grab';
  if (tool === 'select') return 'default';
  if (tool === 'text') return 'text';
  if (tool === 'pencil') return PENCIL;
  if (tool === 'highlighter') return MARKER;
  // The eraser draws its own ring at its real size.
  if (tool === 'eraser') return 'none';
  return 'crosshair';
}
