// Menu actions that turn what is on the board into new shapes.
import { createObj } from '../model/factory';
import { knife } from '../model/knife';
import { fromWorld } from '../model/path';
import { traceOutlines } from '../model/trace';
import * as cmd from '../store/commands';
import { useEditor } from '../store/editor';
import { db } from '../storage/db';
import { fail, toast } from '../ui/controls';

/** Uses the selected straight line as the blade. */
export async function cutWithLine() {
  try {
    const { selection, page } = useEditor.getState();
    const line = selection.length === 1 ? page().objects[selection[0]] : undefined;
    if (!line || line.type !== 'line') return toast('Draw a line across what you want to cut, select it, then run this again.');
    const [a, b] = line.points ?? [[0, 0], [1, 1]];
    const at = ([u, v]: number[]) => ({ x: line.x + u * line.width, y: line.y + v * line.height });
    const rest = { ...page(), objects: { ...page().objects }, order: page().order.filter((i) => i !== line.id) };
    delete rest.objects[line.id];
    const next = await knife(rest, at(a), at(b));
    if (!next) return toast('The line does not cross a shape or stroke.');
    useEditor.getState().commit(() => next);
    useEditor.setState({ selection: [] });
  } catch (e) { fail(e); }
}

/** Adds one editable shape that follows the dark areas of the selected picture. */
export async function traceSelected() {
  try {
    const { selection, page } = useEditor.getState();
    const o = selection.length === 1 ? page().objects[selection[0]] : undefined;
    if (!o || o.type !== 'image' || !o.assetId) return toast('Select one picture first.');
    const row = await db.assets.get(o.assetId);
    if (!row) throw new Error('The picture file is missing.');
    const bitmap = await createImageBitmap(row.blob);
    const k = Math.min(1, 600 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * k));
    canvas.height = Math.max(1, Math.round(bitmap.height * k));
    const ctx = canvas.getContext('2d')!;
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const rings = traceOutlines(ctx.getImageData(0, 0, canvas.width, canvas.height), 128);
    if (!rings.length) return toast('No dark areas were found to trace.');
    const x = o.x + o.width + 24;
    const paths = rings.map((ring) => ({ closed: true, nodes: ring.map((p) => ({ p: { x: x + (p.x / canvas.width) * o.width, y: o.y + (p.y / canvas.height) * o.height } })) }));
    const shape = createObj('vector', { ...fromWorld(paths), fill: '#1b1b1f', name: 'Traced picture' });
    shape.stroke = null;
    useEditor.getState().commit((p) => cmd.addObj(p, shape));
    useEditor.setState({ selection: [shape.id] });
  } catch (e) { fail(e); }
}
