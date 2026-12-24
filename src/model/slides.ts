import type { Page } from './types';

/** Frames in reading order: rows top to bottom, then left to right. */
export function slides(page: Page): string[] {
  const frames = page.order.map((i) => page.objects[i]).filter((o) => o?.type === 'frame' && o.visible);
  return frames.sort((a, b) => (Math.abs(a.y - b.y) < Math.min(a.height, b.height) / 2 ? a.x - b.x : a.y - b.y)).map((o) => o.id);
}
