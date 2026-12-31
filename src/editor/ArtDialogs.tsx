// Warped lettering and mesh gradients. Each is added as a picture; the original text or shape stays.
import { useEffect, useMemo, useRef, useState } from 'react';
import { SHAPES, envelope, meshPixels, type Edge } from '../model/artwarp';
import { createObj, textStyle } from '../model/factory';
import type { Obj } from '../model/types';
import { renderCanvas } from '../export/exporter';
import * as cmd from '../store/commands';
import { useEditor } from '../store/editor';
import { storeImage } from '../storage/assets';
import { Dialog, fail } from '../ui/controls';
import { viewCenter } from './Canvas';
import { toBlob, toCanvas } from './retouchLayers';

async function addPicture(pixels: ImageData | { data: Uint8ClampedArray; width: number; height: number }, name: string, box: Partial<Obj>) {
  const meta = await storeImage(await toBlob(pixels), name);
  const s = useEditor.getState();
  const o = createObj('image', { name, assetId: meta.id, ...box });
  s.commitDoc((d) => ({ ...d, assets: { ...d.assets, [meta.id]: meta } }));
  s.commit((p) => cmd.addObj(p, o));
  s.setTool('select');
  s.select([o.id]);
}

const selected = () => {
  const s = useEditor.getState();
  return s.selection.length === 1 ? s.page().objects[s.selection[0]] : undefined;
};

export function WarpTextDialog({ onClose }: { onClose: () => void }) {
  const [chosen] = useState(selected);
  const [words, setWords] = useState(chosen?.text?.content || 'Hello');
  const [color, setColor] = useState('#c0164a');
  const [top, setTop] = useState<Edge>(SHAPES.Arch.top);
  const [bottom, setBottom] = useState<Edge>(SHAPES.Arch.bottom);
  const [flat, setFlat] = useState<ImageData | null>(null);
  const view = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    let live = true;
    const content = words.slice(0, 200) || ' ';
    const style = textStyle({ ...chosen?.text, content, runs: undefined, size: 96, align: 'center', weight: 700 });
    const probe = document.createElement('canvas').getContext('2d')!;
    probe.font = `700 96px ${style.font}, sans-serif`;
    const lines = content.split('\n');
    const width = Math.min(2400, Math.ceil(Math.max(...lines.map((l) => probe.measureText(l).width)) * 1.1) + 40), height = lines.length * 130 + 10;
    const text = createObj('text', { x: 0, y: 0, width, height, fill: color, text: style });
    const page = { ...useEditor.getState().page(), objects: { [text.id]: text }, order: [text.id] };
    void renderCanvas({ page, ids: [text.id], box: { x: 0, y: 0, width, height }, name: 'Text' }, 1, null)
      .then((c) => live && setFlat(c.getContext('2d')!.getImageData(0, 0, c.width, c.height)))
      .catch(fail);
    return () => { live = false; };
  }, [words, color, chosen]);

  const bent = useMemo(() => flat && envelope(flat, top, bottom), [flat, top, bottom]);
  useEffect(() => {
    const c = view.current;
    if (!c || !bent) return;
    const made = toCanvas(bent);
    c.width = made.width;
    c.height = made.height;
    c.getContext('2d')!.drawImage(made, 0, 0);
  }, [bent]);

  const add = async () => {
    try {
      const at = chosen ? { x: chosen.x, y: chosen.y + chosen.height + 20 } : viewCenter();
      const k = chosen ? Math.min(1, chosen.width / bent!.width) : 0.5;
      await addPicture(bent!, 'Warped text', { ...at, width: Math.round(bent!.width * k), height: Math.round(bent!.height * k) });
      onClose();
    } catch (e) { fail(e); }
  };
  const sliders = (name: string, edge: Edge, set: (e: Edge) => void) => ['left', 'middle', 'right'].map((side, i) => (
    <label key={name + side} className="field"><span>{name} {side}</span>
      <input type="range" aria-label={`${name} ${side}`} min={-150} max={150} value={Math.round(edge[i] * 100)} onChange={(e) => set(edge.map((v, j) => (j === i ? Number(e.target.value) / 100 : v)) as Edge)} />
    </label>
  ));
  return (
    <Dialog title="Warp text" onClose={onClose} wide>
      <label className="field"><span>Words</span><textarea aria-label="Words to warp" rows={2} value={words} onChange={(e) => setWords(e.target.value)} /></label>
      <div className="btn-row">
        <select aria-label="Warp shape" value="" onChange={(e) => { setTop(SHAPES[e.target.value].top); setBottom(SHAPES[e.target.value].bottom); }}>
          <option value="" disabled>Choose a shape</option>
          {Object.keys(SHAPES).map((n) => <option key={n}>{n}</option>)}
        </select>
        <input type="color" className="swatch custom" aria-label="Text colour" value={color} onChange={(e) => setColor(e.target.value)} />
      </div>
      <canvas ref={view} className="develop-view" role="img" aria-label="Warped text preview" />
      <div className="grid-2">{sliders('Top', top, setTop)}{sliders('Bottom', bottom, setBottom)}</div>
      <button type="button" className="btn primary block" disabled={!bent} onClick={() => void add()}>Add to board</button>
    </Dialog>
  );
}

const START = ['#ff7a59', '#ffb347', '#ffe66d', '#c0164a', '#e85d9e', '#7bdff2', '#3b2d7a', '#4a6fd4', '#35c9a1'];

export function MeshDialog({ onClose }: { onClose: () => void }) {
  const [shape] = useState(selected);
  const [colors, setColors] = useState(START);
  const [mid, setMid] = useState({ x: 50, y: 50 });
  const view = useRef<HTMLCanvasElement>(null);
  const centre = { x: mid.x / 100, y: mid.y / 100 };
  useEffect(() => {
    const p = meshPixels(160, 120, colors, centre);
    view.current!.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(p.data), 160, 120), 0, 0);
  });
  const add = async () => {
    try {
      const inside = shape && shape.type !== 'group' && shape.type !== 'connector' ? shape : undefined;
      const box = inside ? { x: inside.x, y: inside.y, width: inside.width, height: inside.height, rotation: inside.rotation, clipTo: inside.id }
        : { ...viewCenter(), width: 480, height: 360 };
      const k = Math.min(1, 1200 / Math.max(box.width, box.height));
      await addPicture(meshPixels(Math.max(2, Math.round(box.width * k)), Math.max(2, Math.round(box.height * k)), colors, centre), 'Mesh gradient', box);
      onClose();
    } catch (e) { fail(e); }
  };
  return (
    <Dialog title="Mesh gradient" onClose={onClose} wide>
      <canvas ref={view} width={160} height={120} className="mesh-view" role="img" aria-label="Gradient preview" />
      <div className="mesh-colours">
        {colors.map((c, i) => <input key={i} type="color" aria-label={`Colour ${i + 1}`} value={c} onChange={(e) => setColors(colors.map((v, j) => (j === i ? e.target.value : v)))} />)}
      </div>
      {(['x', 'y'] as const).map((k) => (
        <label key={k} className="field"><span>{k === 'x' ? 'Middle across' : 'Middle down'}</span>
          <input type="range" aria-label={k === 'x' ? 'Middle across' : 'Middle down'} min={5} max={95} value={mid[k]} onChange={(e) => setMid({ ...mid, [k]: Number(e.target.value) })} />
        </label>
      ))}
      <p className="hint">{shape ? 'The gradient is painted inside the selected shape.' : 'Select a shape first to paint the gradient inside it.'}</p>
      <button type="button" className="btn primary block" onClick={() => void add()}>Add to board</button>
    </Dialog>
  );
}
