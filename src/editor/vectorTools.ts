// Pen tool and node editing gestures.
import { createObj } from '../model/factory';
import { deleteNode, fromWorld, insertNode, nearestSegment, toggleSmooth, worldPaths, type WNode, type WPath } from '../model/path';
import type { Page, Point } from '../model/types';
import * as cmd from '../store/commands';
import { useEditor } from '../store/editor';
import type { Drag, Ptr } from './interaction';

/** The outline being drawn with the pen; it joins the document only when finished. */
export const pen: { nodes: WNode[]; cursor: Point | null; redraw: () => void } = { nodes: [], cursor: null, redraw: () => {} };

const s = () => useEditor.getState();
const near = (a: Point, b: Point, px = 8) => Math.hypot(a.x - b.x, a.y - b.y) * s().view.zoom <= px;
const mirror = (p: Point, about: Point): Point => ({ x: about.x * 2 - p.x, y: about.y * 2 - p.y });

export function finishPen(closed: boolean, parentOf: (p: Point) => string | null, switchTool = true) {
  // A double-click lands two nodes in the same place.
  const nodes = pen.nodes.filter((n, i) => !i || !near(n.p, pen.nodes[i - 1].p, 3));
  pen.nodes = [];
  pen.cursor = null;
  pen.redraw();
  if (nodes.length < 2) return;
  const page = s().page();
  const parentId = parentOf(nodes[0].p);
  const count = Object.values(page.objects).filter((o) => o.type === 'vector').length + 1;
  const o = createObj('vector', {
    name: `Path ${count}`, parentId, fill: closed ? '#dfe4fb' : null, stroke: { color: '#1c1d21', width: 2, dash: 'solid' },
    ...fromWorld([{ closed, nodes }]),
  });
  s().commit((p) => cmd.addObj(p, o, parentId));
  if (!switchTool) return;
  s().setTool('select');
  s().select([o.id]);
}

export function penDown(start: Ptr, parentOf: (p: Point) => string | null): Drag | null {
  if (pen.nodes.length > 1 && near(start.world, pen.nodes[0].p)) {
    finishPen(true, parentOf);
    return null;
  }
  const node: WNode = { p: start.world };
  pen.nodes = [...pen.nodes, node];
  pen.redraw();
  return {
    move: (p) => {
      if (near(p.world, node.p, 4)) return;
      node.out = p.world;
      node.in = mirror(p.world, node.p);
      pen.redraw();
    },
    up: () => pen.redraw(),
  };
}

/** Writes edited outlines back to the object. */
const write = (id: string, paths: WPath[]) => (page: Page) =>
  cmd.patch(page, [id], () => ({ ...fromWorld(paths), flipX: false, flipY: false }));

export function deleteSelectedNode() {
  const { nodes } = s();
  if (!nodes?.sel) return false;
  const o = s().page().objects[nodes.id];
  if (!o) return false;
  const paths = deleteNode(worldPaths(o), ...nodes.sel);
  s().commit(paths.length ? write(o.id, paths) : (p) => cmd.remove(p, [o.id]));
  useEditor.setState({ nodes: paths.length ? { id: o.id, sel: null } : null });
  return true;
}

export function nodeDoubleClick(world: Point): boolean {
  const { nodes } = s();
  const o = nodes && s().page().objects[nodes.id];
  if (!o) return false;
  const paths = worldPaths(o);
  for (let i = 0; i < paths.length; i++) {
    const k = paths[i].nodes.findIndex((n) => near(n.p, world));
    if (k >= 0) {
      s().commit(write(o.id, toggleSmooth(paths, i, k)));
      useEditor.setState({ nodes: { id: o.id, sel: [i, k] } });
      return true;
    }
  }
  const hit = nearestSegment(paths, world);
  if (!hit || hit.distance * s().view.zoom > 8) return false;
  s().commit(write(o.id, insertNode(paths, hit.path, hit.seg, hit.t)));
  useEditor.setState({ nodes: { id: o.id, sel: [hit.path, hit.seg + 1] } });
  return true;
}

/** A press while editing nodes. Null means it was not on the path, so normal selection applies. */
export function nodeDown(start: Ptr): Drag | null {
  const { nodes, selection } = s();
  const o = nodes && selection[0] === nodes.id ? s().page().objects[nodes.id] : undefined;
  if (!o || !nodes) return null;
  const paths = worldPaths(o);
  const drag = (apply: (paths: WPath[], p: Ptr) => void): Drag => {
    const page = s().page();
    s().begin();
    return {
      move: (p) => {
        const next = worldPaths(o);
        apply(next, p);
        s().preview(() => write(o.id, next)(page));
      },
      up: () => s().end(),
    };
  };
  if (nodes.sel) {
    const [i, k] = nodes.sel;
    const node = paths[i]?.nodes[k];
    for (const key of ['in', 'out'] as const) {
      if (!node?.[key] || !near(node[key]!, start.world)) continue;
      return drag((next, p) => {
        const n = next[i].nodes[k], other = key === 'in' ? 'out' : 'in';
        n[key] = p.world;
        // Smooth points keep the two handles in line unless Alt breaks them.
        const o2 = n[other];
        if (o2 && !p.alt) {
          const len = Math.hypot(o2.x - n.p.x, o2.y - n.p.y), d = Math.hypot(p.world.x - n.p.x, p.world.y - n.p.y) || 1;
          n[other] = { x: n.p.x - ((p.world.x - n.p.x) / d) * len, y: n.p.y - ((p.world.y - n.p.y) / d) * len };
        }
      });
    }
  }
  for (let i = 0; i < paths.length; i++) {
    const k = paths[i].nodes.findIndex((n) => near(n.p, start.world));
    if (k < 0) continue;
    useEditor.setState({ nodes: { id: o.id, sel: [i, k] } });
    return drag((next, p) => {
      const n = next[i].nodes[k], dx = p.world.x - start.world.x, dy = p.world.y - start.world.y;
      for (const key of ['p', 'in', 'out'] as const) if (n[key]) n[key] = { x: n[key]!.x + dx, y: n[key]!.y + dy };
    });
  }
  const hit = nearestSegment(paths, start.world);
  if (hit && hit.distance * s().view.zoom <= 8) return { move: () => {}, up: () => {} };
  useEditor.setState({ nodes: null });
  return null;
}
