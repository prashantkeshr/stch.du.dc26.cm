// The fill bucket: colour whatever closed outline is under the pointer.
import { createObj } from './factory';
import { faceAt, isNetwork, paintRegion } from './regions';
import { center, rotate, shapeVertices } from './geometry';
import type { Obj, Page, Point } from './types';

const inPolygon = (p: Point, ring: Point[]) => ring.reduce((inside, a, i) => {
  const b = ring[(i + 1) % ring.length];
  return a.y > p.y !== b.y > p.y && p.x < a.x + ((p.y - a.y) / (b.y - a.y)) * (b.x - a.x) ? !inside : inside;
}, false);

const strokePoints = (o: Obj): Point[] => (o.points ?? []).map(([u, v]) => ({ x: o.x + u * o.width, y: o.y + v * o.height }));
/** A drawing counts as closed when its ends are near each other compared with its size. */
const closedStroke = (o: Obj) => {
  const p = strokePoints(o);
  return o.type === 'path' && p.length > 3 && Math.hypot(p[0].x - p[p.length - 1].x, p[0].y - p[p.length - 1].y) <= Math.max(12, Math.max(o.width, o.height) * 0.2);
};

function contains(o: Obj, at: Point): boolean {
  const p = o.rotation ? rotate(at, center(o), -o.rotation) : at;
  const boxed = p.x >= o.x && p.x <= o.x + o.width && p.y >= o.y && p.y <= o.y + o.height;
  if (!boxed) return false;
  if (isNetwork(o)) return !!faceAt(o, p);
  if (o.type === 'ellipse') return ((p.x - o.x) / o.width * 2 - 1) ** 2 + ((p.y - o.y) / o.height * 2 - 1) ** 2 <= 1;
  if (o.type === 'polygon' || o.type === 'star') return inPolygon(p, shapeVertices({ ...o, rotation: 0 }));
  if (o.type === 'path') return inPolygon(p, strokePoints(o));
  return true;
}

/** Id of the topmost closed object under the point, looking inside frames and groups. */
export function regionAt(page: Page, at: Point): string | null {
  const search = (ids: string[]): string | null => {
    for (let i = ids.length - 1; i >= 0; i--) {
      const o = page.objects[ids[i]];
      if (!o.visible || o.locked) continue;
      const inner = o.children && search(o.children);
      if (inner) return inner;
      const fillable = ['rect', 'ellipse', 'polygon', 'star', 'vector', 'frame'].includes(o.type) || closedStroke(o);
      if (fillable && contains(o, at)) return o.id;
    }
    return null;
  };
  return search(page.order);
}

/** The page with that region coloured, or null when there is nothing closed there. */
export function fillAt(page: Page, at: Point, color: string): Page | null {
  const id = regionAt(page, at);
  if (!id) return null;
  const o = page.objects[id];
  if (isNetwork(o)) {
    const local = o.rotation ? rotate(at, center(o), -o.rotation) : at;
    const regions = paintRegion(o, local, color);
    return regions && { ...page, objects: { ...page.objects, [id]: { ...o, regions: regions.length ? regions : undefined } } };
  }
  if (o.type !== 'path') return { ...page, objects: { ...page.objects, [id]: { ...o, fill: color, fillToken: undefined, gradient: undefined } } };
  const behind = createObj('vector', {
    name: 'Fill', x: o.x, y: o.y, width: o.width, height: o.height, rotation: o.rotation, parentId: o.parentId, fill: color, stroke: null,
    paths: [{ closed: true, nodes: (o.points ?? []).map(([u, v]) => ({ u, v })) }],
  });
  const insert = (list: string[]) => list.flatMap((i) => (i === id ? [behind.id, i] : [i]));
  const objects = { ...page.objects, [behind.id]: behind };
  if (o.parentId) objects[o.parentId] = { ...objects[o.parentId], children: insert(objects[o.parentId].children!) };
  return { ...page, objects, order: o.parentId ? page.order : insert(page.order) };
}
