// Menu actions that turn what is on the board into new shapes.
import { createObj, textStyle } from '../model/factory';
import { knife } from '../model/knife';
import { flattenPaths, fromWorld, outlinesOf } from '../model/path';
import { offsetRing, strokeRing } from '../model/offset';
import { applyMaster, stampFooter } from '../model/textops';
import { download } from '../export/exporter';
import type { Obj } from '../model/types';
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

/** Adds several objects as one group and selects it. */
export function place(made: Obj[], name: string) {
  const s = useEditor.getState();
  let id: string | null = null;
  s.commit((p) => {
    const next = made.reduce((page, o) => cmd.addObj(page, o), p);
    const grouped = cmd.group(next, made.map((o) => o.id));
    id = grouped.id;
    return id ? cmd.patch(grouped.page, [id], () => ({ name })) : grouped.page;
  });
  s.setTool('select');
  s.select([id ?? made[0].id]);
}

const picked = () => {
  const { selection, page } = useEditor.getState();
  return selection.map((i) => page().objects[i]).filter(Boolean);
};
const addShape = (paths: Parameters<typeof fromWorld>[0], over: Partial<Obj>) => {
  const shape = createObj('vector', { ...fromWorld(paths), ...over });
  useEditor.getState().commit((p) => cmd.addObj(p, shape));
  useEditor.getState().select([shape.id]);
};
const rings = (o: Obj) => {
  const outlines = outlinesOf(o);
  return outlines ? flattenPaths(outlines, 12) : [];
};

export function offsetSelected(distance: number) {
  const o = picked()[0];
  const lines = o ? rings(o) : [];
  if (!lines.length || !distance) return toast('Select one closed shape and give a distance.');
  addShape(lines.map((r) => ({ closed: true, nodes: offsetRing(r, distance).map((p) => ({ p })) })), { name: 'Offset', fill: null });
}

export function outlineStroke() {
  const o = picked()[0];
  if (!o?.points || !o.stroke) return toast('Select one drawn stroke or line.');
  const line = o.points.map(([u, v]) => ({ x: o.x + u * o.width, y: o.y + v * o.height }));
  const ring = strokeRing(line, Math.max(2, o.stroke.width));
  if (!ring.length) return toast('That stroke is too short.');
  addShape([{ closed: true, nodes: ring.map((p) => ({ p })) }], { name: 'Stroke shape', fill: o.stroke.color, stroke: null });
}

export function addMeasurement() {
  const all = picked();
  if (!all.length) return toast('Select something to measure.');
  const made = all.map((o) => {
    const linear = o.points && (o.type === 'line' || o.type === 'arrow');
    const content = linear ? `${Math.round(Math.hypot(o.width, o.height))} px` : `${Math.round(o.width)} × ${Math.round(o.height)} px`;
    return createObj('text', { name: 'Measurement', x: o.x, y: o.y + o.height + 6, width: Math.max(90, o.width), height: 18, fill: '#c0164a', text: textStyle({ content, size: 12, align: 'center' }) });
  });
  useEditor.getState().commit((p) => made.reduce((page, o) => cmd.addObj(page, o), p));
}

export function applyFooter(words: string, numbers: boolean) {
  if (!Object.values(useEditor.getState().page().objects).some((o) => o.type === 'frame')) return toast('Add a frame first.');
  useEditor.getState().commit((p) => stampFooter(p, words, numbers));
}

export function masterFromSelection() {
  const s = useEditor.getState();
  const next = applyMaster(s.page(), s.selection);
  if (next === s.page()) return toast('Select objects that sit inside one frame.');
  s.commit(() => next);
}

export function readAloud() {
  if (!('speechSynthesis' in window)) return toast('This browser cannot read aloud.');
  if (speechSynthesis.speaking) return speechSynthesis.cancel();
  const chosen = picked();
  const words = (chosen.length ? chosen : Object.values(useEditor.getState().page().objects)).map((o) => o.text?.content).filter(Boolean).join('. ');
  if (!words) return toast('There is no text to read.');
  speechSynthesis.speak(new SpeechSynthesisUtterance(words.slice(0, 5000)));
}

export function voiceType(at: { x: number; y: number }) {
  const Recognition = (window as any).SpeechRecognition ?? (window as any).webkitSpeechRecognition;
  if (!Recognition) return toast('Voice typing is not available in this browser.');
  if (!window.confirm('Voice typing uses your browser’s speech service, which may send the audio to the browser maker. Start listening?')) return;
  const listen = new Recognition();
  listen.lang = navigator.language;
  listen.onresult = (e: any) => {
    const content = String(e.results[0][0].transcript);
    const box = createObj('text', { x: at.x - 160, y: at.y, width: 320, height: 28, text: textStyle({ content }) });
    useEditor.getState().commit((p) => cmd.addObj(p, box));
    useEditor.getState().select([box.id]);
  };
  listen.onerror = () => toast('Nothing was heard.');
  listen.start();
  toast('Listening…');
}

export function exportMyShapes() {
  const kept = localStorage.getItem('dsketch:shapes');
  if (!kept || kept === '[]') return toast('There are no saved shapes yet.');
  download(new Blob([kept], { type: 'application/json' }), 'my-shapes.json');
}

/** Adds the shapes in a library file to My shapes. Each object is checked as an imported project would be. */
export async function importShapes(file: File) {
  try {
    if (file.size > 2_000_000) throw new Error('That file is too large for a shape library.');
    const list = JSON.parse(await file.text());
    if (!Array.isArray(list)) throw new Error('That is not a shape library.');
    const kept = JSON.parse(localStorage.getItem('dsketch:shapes') ?? '[]') as unknown[];
    const good = list.filter((x) => x && typeof x.name === 'string' && Array.isArray(x.objects)).slice(0, 100);
    if (!good.length) throw new Error('No shapes were found in that file.');
    localStorage.setItem('dsketch:shapes', JSON.stringify([...kept, ...good].slice(-100)));
    toast(`Added ${good.length} to My shapes.`);
  } catch (e) { fail(e); }
}
