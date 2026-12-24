// Resize rules: where the contents of a frame go when the frame changes size.
import * as cmd from '../store/commands';
import { boundsOf } from './tree';
import type { Page, Pin } from './types';

/** New start and length along one axis. */
function place(rule: Pin, at: number, size: number, from: number, was: number, to: number, now: number): [number, number] {
  const before = at - from, after = from + was - (at + size);
  if (rule === 'end') return [to + now - after - size, size];
  if (rule === 'both') return [to + before, Math.max(1, now - before - after)];
  if (rule === 'center') return [at + (to + now / 2) - (from + was / 2), size];
  if (rule === 'scale' && was) return [to + before * (now / was), size * (now / was)];
  return [to + before, size];
}

export function applyPins(before: Page, after: Page): Page {
  let next = after;
  for (const frame of Object.values(after.objects)) {
    const old = before.objects[frame.id];
    if (frame.type !== 'frame' || frame.layout || !old || (old.width === frame.width && old.height === frame.height)) continue;
    for (const id of frame.children ?? []) {
      const child = next.objects[id];
      // Children the same edit already moved are left where it put them.
      if (!child?.pin || child !== before.objects[id]) continue;
      const box = boundsOf(next, id);
      const [x, width] = place(child.pin.x, box.x, box.width, old.x, old.width, frame.x, frame.width);
      const [y, height] = place(child.pin.y, box.y, box.height, old.y, old.height, frame.y, frame.height);
      next = child.type === 'group' || child.conn ? cmd.scaleTo(next, [id], box, { x, y, width, height })
        : cmd.patch(next, [id], () => ({ x: child.x + x - box.x, y: child.y + y - box.y, width: child.width + width - box.width, height: child.height + height - box.height }));
    }
  }
  return next;
}
