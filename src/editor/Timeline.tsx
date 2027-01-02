// The frame strip: pages in a row, each held for some ticks, with in-between frames and a sound track.
import { useEffect, useRef, useState } from 'react';
import { download, renderCanvas, target } from '../export/exporter';
import { encodeGif } from '../export/gif';
import { frameList, tween } from '../model/animation';
import { uid } from '../model/factory';
import type { Page } from '../model/types';
import { switchPage, useEditor } from '../store/editor';
import { fail, toast } from '../ui/controls';

/** Every frame drawn to one shared box, so nothing jumps between them. */
async function drawFrames(pages: Page[], side: number): Promise<HTMLCanvasElement[]> {
  const boxes = pages.map((p) => target(p, 'page', [])?.box).filter((b) => !!b);
  if (!boxes.length) throw new Error('The pages are empty.');
  const x = Math.min(...boxes.map((b) => b.x)), y = Math.min(...boxes.map((b) => b.y));
  const box = { x, y, width: Math.max(...boxes.map((b) => b.x + b.width)) - x, height: Math.max(...boxes.map((b) => b.y + b.height)) - y };
  const k = Math.min(1, side / Math.max(box.width, box.height));
  const out: HTMLCanvasElement[] = [];
  for (const p of pages) out.push(await renderCanvas({ page: p, ids: p.order.filter((i) => p.objects[i]?.visible), box, name: p.name }, k, '#ffffff'));
  return out;
}

function Frame({ page, n, on }: { page: Page; n: number; on: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let live = true;
    const t = target(page, 'page', []);
    if (!t) { ref.current!.width = ref.current!.width; return; }
    void renderCanvas(t, Math.min(1, 96 / Math.max(t.box.width, t.box.height)), '#ffffff').then((img) => {
      const c = ref.current;
      if (!live || !c) return;
      c.width = img.width;
      c.height = img.height;
      c.getContext('2d')!.drawImage(img, 0, 0);
    });
    return () => { live = false; };
  }, [page]);
  return (
    <button type="button" className={`look${on ? ' on' : ''}`} aria-pressed={on} aria-label={`Frame ${n}`} onClick={() => switchPage(page.id)}>
      <canvas ref={ref} width={96} height={64} aria-hidden />
      <span>{n}{(page.hold ?? 1) > 1 ? ` × ${page.hold}` : ''}</span>
    </button>
  );
}

export function Timeline({ view, busy, setBusy }: { view: React.RefObject<HTMLCanvasElement | null>; busy: string; setBusy: (v: string) => void }) {
  const pages = useEditor((s) => s.doc.pages);
  const activeId = useEditor((s) => s.doc.activePageId);
  const [fps, setFps] = useState(8);
  const [count, setCount] = useState(3);
  const [sound, setSound] = useState<File | null>(null);
  const run = useRef(0);
  const stopSound = useRef(() => {});
  useEffect(() => () => { run.current++; stopSound.current(); }, []);
  const at = Math.max(0, pages.findIndex((p) => p.id === activeId));

  const change = (next: (list: Page[]) => Page[], open?: string) => useEditor.getState().commitDoc((d) => ({ ...d, pages: next(d.pages), activePageId: open ?? d.activePageId }));
  const insert = (added: Page[], open: string) => change((list) => [...list.slice(0, at + 1), ...added, ...list.slice(at + 1)], open);

  /** The sound starts with the first frame; for a saved video it is mixed into the recording. */
  const startSound = async (into?: MediaStream) => {
    if (!sound) return;
    const ctx = new AudioContext();
    const src = ctx.createBufferSource();
    src.buffer = await ctx.decodeAudioData(await sound.arrayBuffer());
    if (into) {
      const out = ctx.createMediaStreamDestination();
      src.connect(out);
      into.addTrack(out.stream.getAudioTracks()[0]);
    } else src.connect(ctx.destination);
    src.start();
    stopSound.current = () => { stopSound.current = () => {}; src.stop(); void ctx.close(); };
  };

  const play = async (save: 'gif' | 'video' | null) => {
    const mine = ++run.current;
    try {
      setBusy(save ? 'Saving…' : 'Playing…');
      const drawn = await drawFrames(pages, 800);
      const ticks = frameList(pages);
      const c = view.current!;
      c.width = drawn[0].width;
      c.height = drawn[0].height;
      const ctx = c.getContext('2d')!;
      if (save === 'gif') {
        const data = ticks.map((i) => drawn[i].getContext('2d')!.getImageData(0, 0, c.width, c.height).data);
        download(new Blob([encodeGif(data, c.width, c.height, 1000 / fps) as BlobPart], { type: 'image/gif' }), 'animation.gif');
      } else {
        ctx.drawImage(drawn[0], 0, 0);
        const parts: Blob[] = [];
        let recorder: MediaRecorder | undefined;
        const stream = save ? c.captureStream(30) : undefined;
        await startSound(stream);
        if (stream) {
          recorder = new MediaRecorder(stream, { mimeType: 'video/webm' });
          recorder.ondataavailable = (e) => parts.push(e.data);
          recorder.start();
        }
        const times = save ? 1 : 3;
        for (let i = 0; i < ticks.length * times && mine === run.current; i++) {
          ctx.drawImage(drawn[ticks[i % ticks.length]], 0, 0);
          await new Promise((res) => setTimeout(res, 1000 / fps));
        }
        stopSound.current();
        if (recorder) {
          await new Promise<void>((res) => { recorder!.onstop = () => res(); recorder!.stop(); });
          download(new Blob(parts, { type: 'video/webm' }), 'animation.webm');
        }
      }
    } catch (e) { stopSound.current(); fail(e); }
    setBusy('');
  };

  return (
    <>
      <div className="looks" role="group" aria-label="Timeline">
        {pages.map((p, i) => <Frame key={p.id} page={p} n={i + 1} on={i === at} />)}
      </div>
      <div className="btn-row wrap-row">
        <button type="button" className="btn" onClick={() => {
          const copy = { ...pages[at], id: uid(), name: `Page ${pages.length + 1}`, comments: undefined };
          insert([copy], copy.id);
        }}>Copy as next frame</button>
        <label>Hold this frame for <input type="number" aria-label="Hold this frame" min={1} max={48} value={pages[at].hold ?? 1} onChange={(e) => {
          const hold = Math.min(48, Math.max(1, Math.round(Number(e.target.value)) || 1));
          change((list) => list.map((p, i) => (i === at ? { ...p, hold: hold > 1 ? hold : undefined } : p)));
        }} /></label>
      </div>
      <div className="btn-row wrap-row">
        <label>In-between frames <input type="number" aria-label="In-between frames" min={1} max={24} value={count} onChange={(e) => setCount(Math.min(24, Math.max(1, Math.round(Number(e.target.value)) || 1)))} /></label>
        <button type="button" className="btn" disabled={at >= pages.length - 1} onClick={() => {
          const next = pages[at + 1];
          if (!Object.keys(pages[at].objects).some((id) => next.objects[id])) return toast('Nothing matches the next frame. Make it with "Copy as next frame", then move things.');
          insert(tween(pages[at], next, count), pages[at].id);
        }}>Fill to the next frame</button>
      </div>
      <div className="btn-row wrap-row">
        <label>Frames a second <input type="number" aria-label="Frames a second" min={1} max={30} value={fps} onChange={(e) => setFps(Math.min(30, Math.max(1, Number(e.target.value) || 1)))} /></label>
        <button type="button" className="btn" disabled={!!busy || pages.length < 2} onClick={() => void play(null)}>Play frames</button>
        <button type="button" className="btn" disabled={!!busy || pages.length < 2} onClick={() => void play('gif')}>Save frames as GIF</button>
        <button type="button" className="btn" disabled={!!busy || pages.length < 2 || typeof MediaRecorder === 'undefined'} onClick={() => void play('video')}>Save frames as video</button>
      </div>
      <label className="field"><span>Sound</span><input type="file" aria-label="Sound file" accept="audio/*" onChange={(e) => setSound(e.target.files?.[0] ?? null)} /></label>
      <p className="hint">Sound plays with the frames and goes into the saved video, not the GIF. It is not stored in the board. Turn on Onion skin under Aids to see the frame before.</p>
    </>
  );
}
