// Replay how the board was built, save it as a video, or record the screen or your voice.
import { useEffect, useRef, useState } from 'react';
import { download, renderCanvas, target } from '../export/exporter';
import { encodeGif } from '../export/gif';
import { frameAt, timeline } from '../model/replay';
import { useEditor } from '../store/editor';
import { Dialog, fail, toast } from '../ui/controls';

export function MotionDialog({ onClose }: { onClose: () => void }) {
  const page = useEditor((s) => s.page());
  const selection = useEditor((s) => s.selection);
  const view = useRef<HTMLCanvasElement>(null);
  const [busy, setBusy] = useState('');
  const [rec, setRec] = useState<MediaRecorder | null>(null);
  const run = useRef(0);
  const recording = useRef<MediaRecorder | null>(null);
  useEffect(() => () => { run.current++; recording.current?.stop(); }, []);
  const total = timeline(page).total;
  const one = selection.length === 1 ? page.objects[selection[0]] : undefined;
  const timing = (one?.meta?.timing ?? {}) as { delay?: number; duration?: number };
  const setTiming = (key: 'delay' | 'duration', seconds: string) => useEditor.getState().commit((p) => {
    const o = p.objects[one!.id];
    return { ...p, objects: { ...p.objects, [o.id]: { ...o, meta: { ...o.meta, timing: { ...timing, [key]: seconds === '' ? undefined : Number(seconds) * 1000 } } } } };
  });

  const draw = async (ms: number, k: number) => {
    const full = target(page, 'page', []);
    if (!full) throw new Error('The page is empty.');
    const frame = await renderCanvas({ ...full, page: frameAt(page, ms) }, k, '#ffffff');
    const c = view.current!;
    if (c.width !== frame.width || c.height !== frame.height) { c.width = frame.width; c.height = frame.height; }
    c.getContext('2d')!.drawImage(frame, 0, 0);
  };
  const play = async (save: boolean) => {
    const mine = ++run.current;
    try {
      const full = target(page, 'page', []);
      if (!full) return toast('The page is empty.');
      const k = Math.min(1, 1280 / Math.max(full.box.width, full.box.height));
      await draw(0, k);
      let recorder: MediaRecorder | undefined;
      const parts: Blob[] = [];
      if (save) {
        recorder = new MediaRecorder(view.current!.captureStream(30), { mimeType: 'video/webm' });
        recorder.ondataavailable = (e) => parts.push(e.data);
        recorder.start();
      }
      setBusy(save ? 'Saving video…' : 'Playing…');
      const start = performance.now();
      for (let t = 0; t < total + 600 && mine === run.current; t = performance.now() - start) {
        await draw(Math.min(t, total), k);
        await new Promise(requestAnimationFrame);
      }
      if (recorder) {
        await new Promise<void>((res) => { recorder!.onstop = () => res(); recorder!.stop(); });
        if (mine === run.current) download(new Blob(parts, { type: 'video/webm' }), 'replay.webm');
      }
    } catch (e) { fail(e); }
    setBusy('');
  };

  const pages = useEditor((s) => s.doc.pages);
  const [fps, setFps] = useState(8);
  /** Every page is one frame. All share one box, so nothing jumps between them. */
  const flip = async (save: boolean) => {
    const mine = ++run.current;
    try {
      const boxes = pages.map((p) => target(p, 'page', [])?.box).filter((b) => !!b);
      if (!boxes.length) return toast('The pages are empty.');
      const x = Math.min(...boxes.map((b) => b.x)), y = Math.min(...boxes.map((b) => b.y));
      const box = { x, y, width: Math.max(...boxes.map((b) => b.x + b.width)) - x, height: Math.max(...boxes.map((b) => b.y + b.height)) - y };
      const k = Math.min(1, 800 / Math.max(box.width, box.height));
      setBusy(save ? 'Saving GIF…' : 'Playing…');
      const frames: HTMLCanvasElement[] = [];
      for (const p of pages) frames.push(await renderCanvas({ page: p, ids: p.order.filter((i) => p.objects[i]?.visible), box, name: p.name }, k, '#ffffff'));
      const c = view.current!;
      c.width = frames[0].width;
      c.height = frames[0].height;
      const ctx = c.getContext('2d')!;
      if (save) {
        const data = frames.map((f) => f.getContext('2d')!.getImageData(0, 0, c.width, c.height).data);
        download(new Blob([encodeGif(data, c.width, c.height, 1000 / fps) as BlobPart], { type: 'image/gif' }), 'animation.gif');
      } else {
        for (let i = 0; i < frames.length * 3 && mine === run.current; i++) {
          ctx.drawImage(frames[i % frames.length], 0, 0);
          await new Promise((res) => setTimeout(res, 1000 / fps));
        }
      }
    } catch (e) { fail(e); }
    setBusy('');
  };

  const record = async (what: 'screen' | 'voice') => {
    try {
      const stream = what === 'screen' ? await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true }) : await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      const parts: Blob[] = [];
      recorder.ondataavailable = (e) => parts.push(e.data);
      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        download(new Blob(parts, { type: recorder.mimeType }), what === 'screen' ? 'screen.webm' : 'voice.webm');
        recording.current = null;
        setRec(null);
      };
      stream.getTracks()[0].addEventListener('ended', () => recorder.state !== 'inactive' && recorder.stop());
      recorder.start();
      recording.current = recorder;
      setRec(recorder);
    } catch { toast('Recording was not allowed or is not available in this browser.'); }
  };

  return (
    <Dialog title="Replay, video and recording" onClose={onClose} wide>
      <canvas ref={view} className="develop-view" role="img" aria-label="Replay" />
      <div className="btn-row">
        <button type="button" className="btn primary" disabled={!!busy} onClick={() => void play(false)}>Play</button>
        <button type="button" className="btn" disabled={!!busy || typeof MediaRecorder === 'undefined'} onClick={() => void play(true)}>Save as video (WebM)</button>
        <span role="status">{busy || `${(total / 1000).toFixed(1)} seconds`}</span>
      </div>
      {one ? (
        <div className="grid-2">
          {(['delay', 'duration'] as const).map((k) => (
            <label className="field" key={k}><span>{k === 'delay' ? 'Starts at (s)' : 'Lasts (s)'}</span>
              <input type="number" min={0} step={0.1} aria-label={k === 'delay' ? 'Starts at' : 'Lasts'} placeholder="auto" value={timing[k] === undefined ? '' : timing[k]! / 1000} onChange={(e) => setTiming(k, e.target.value)} />
            </label>
          ))}
        </div>
      ) : <p className="hint">Select one object before opening this to set when it appears.</p>}
      <h3 className="check-head">Frame by frame: each page is a frame</h3>
      <div className="btn-row">
        <label>Frames a second <input type="number" aria-label="Frames a second" min={1} max={30} value={fps} onChange={(e) => setFps(Math.min(30, Math.max(1, Number(e.target.value) || 1)))} /></label>
        <button type="button" className="btn" disabled={!!busy || pages.length < 2} onClick={() => void flip(false)}>Play frames</button>
        <button type="button" className="btn" disabled={!!busy || pages.length < 2} onClick={() => void flip(true)}>Save frames as GIF</button>
      </div>
      <p className="hint">Add pages, or duplicate one, and turn on Onion skin under Aids to see the frame before.</p>
      <h3 className="check-head">Record</h3>
      <div className="btn-row">
        {rec ? <button type="button" className="btn primary" onClick={() => rec.stop()}>Stop and save</button> : <>
          <button type="button" className="btn" onClick={() => void record('screen')}>Record screen</button>
          <button type="button" className="btn" onClick={() => void record('voice')}>Record voice</button>
        </>}
      </div>
      <p className="hint">Recordings are saved to your device and are not uploaded. Closing this window stops recording.</p>
    </Dialog>
  );
}
