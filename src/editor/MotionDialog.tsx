// Replay how the board was built, save it as a video, or record the screen or your voice.
import { useEffect, useRef, useState } from 'react';
import { download, renderCanvas, target } from '../export/exporter';
import { frameAt, timeline } from '../model/replay';
import { useEditor } from '../store/editor';
import { Dialog, fail, toast } from '../ui/controls';
import { Timeline } from './Timeline';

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
      <canvas ref={view} className="develop-view replay-view" role="img" aria-label="Replay" />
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
      <Timeline view={view} busy={busy} setBusy={setBusy} />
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
