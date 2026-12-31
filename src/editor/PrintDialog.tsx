import { useEffect, useMemo, useState } from 'react';
import { download, target, type Scope, type Target } from '../export/exporter';
import { SHEETS, sheets, type PrintOptions, type SheetName } from '../model/print';
import { useEditor } from '../store/editor';
import { Dialog } from '../ui/controls';
import { drawSheet, passes, type Inks, type Job, type Look } from './printSheets';

type What = 'page' | 'selection' | 'frames' | 'pages';

export function PrintDialog({ onClose }: { onClose: () => void }) {
  const doc = useEditor((s) => s.doc);
  const page = useEditor((s) => s.page());
  const selection = useEditor((s) => s.selection);
  const frames = page.order.filter((i) => page.objects[i]?.type === 'frame');
  const [what, setWhat] = useState<What>(selection.length ? 'selection' : 'page');
  const [o, setOptions] = useState<PrintOptions>({ paper: 'a4', orientation: 'auto', margin: 10, scale: 'fit', percent: 100, overlap: 10, marks: false, bleed: 0 });
  const [look, setLook] = useState<Look>({ inks: 'colour', mirror: false, background: true, labels: false });
  const [dpi, setDpi] = useState(200);
  const [shown, setShown] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const set = (part: Partial<PrintOptions>) => setOptions((v) => ({ ...v, ...part }));
  const number = (value: string, min: number, max: number) => Math.min(max, Math.max(min, Number(value) || 0));

  const { jobs, problem } = useMemo(() => {
    const scopes: Scope[] = what === 'frames' ? frames.map((id) => `frame:${id}` as Scope) : [what === 'selection' ? 'selection' : 'page'];
    const targets = (what === 'pages' ? doc.pages.map((p) => target(p, 'page', [])) : scopes.map((s) => target(page, s, selection)))
      .filter((t): t is Target => !!t);
    try {
      if (!targets.length) return { jobs: [] as Job[], problem: 'There is nothing to print yet.' };
      // One paper setting serves the whole job, so the first drawing decides which way up it goes.
      const first = sheets(targets[0].box, o);
      const way = o.orientation === 'auto' ? (first[0].width > first[0].height ? 'landscape' : 'portrait') : o.orientation;
      return { jobs: targets.flatMap((t) => sheets(t.box, { ...o, orientation: way }).map((sheet) => ({ target: t, sheet }))), problem: '' };
    } catch (e) {
      return { jobs: [] as Job[], problem: (e as Error).message };
    }
  }, [doc, page, selection, what, o]);

  const labelOf = (job: Job, i: number) => `${doc.name} · ${job.target.name} · sheet ${i + 1} of ${jobs.length}`;
  const total = jobs.length * passes(look);

  /** Every picture of the job in the order it comes out of the printer. */
  const render = async (resolution: number, limit = Infinity) => {
    const out: HTMLCanvasElement[] = [];
    for (let i = 0; i < jobs.length && out.length < limit; i++)
      for (let ink = 0; ink < passes(look) && out.length < limit; ink++)
        out.push(await drawSheet(jobs[i], o, look, resolution, ink, labelOf(jobs[i], i)));
    return out;
  };

  useEffect(() => {
    let live = true;
    setShown([]);
    void render(36, 8).then((list) => { if (live) setShown(list.map((c) => c.toDataURL('image/png'))); }).catch((e) => setError((e as Error).message));
    return () => { live = false; };
  }, [jobs, look]);

  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    setError('');
    try { await work(); } catch (e) { setError((e as Error).message); }
    setBusy(false);
  };
  const toBlob = (c: HTMLCanvasElement) => new Promise<Blob>((done, fail) => c.toBlob((b) => (b ? done(b) : fail(new Error('A sheet was too large to make. Lower the sharpness.'))), 'image/png'));

  const print = () => run(async () => {
    const { width, height } = jobs[0].sheet;
    document.querySelectorAll('.print-root, style[data-print]').forEach((e) => e.remove());
    const root = document.createElement('div');
    root.className = 'print-root';
    const style = document.createElement('style');
    style.dataset.print = '';
    style.textContent = `@page { size: ${width}mm ${height}mm; margin: 0; } @media print { .print-root img { width: ${width}mm; height: ${height}mm; } }`;
    for (const canvas of await render(dpi)) {
      const img = document.createElement('img');
      img.alt = '';
      img.src = URL.createObjectURL(await toBlob(canvas));
      await img.decode();
      root.appendChild(img);
    }
    document.head.appendChild(style);
    document.body.appendChild(root);
    addEventListener('afterprint', () => {
      root.querySelectorAll('img').forEach((img) => URL.revokeObjectURL(img.src));
      root.remove();
      style.remove();
    }, { once: true });
    window.print();
  });

  const savePdf = () => run(async () => {
    const { PDFDocument } = await import('pdf-lib');
    const pdf = await PDFDocument.create();
    for (const canvas of await render(dpi)) {
      const points: [number, number] = [(jobs[0].sheet.width * 72) / 25.4, (jobs[0].sheet.height * 72) / 25.4];
      const png = await pdf.embedPng(new Uint8Array(await (await toBlob(canvas)).arrayBuffer()));
      pdf.addPage(points).drawImage(png, { x: 0, y: 0, width: points[0], height: points[1] });
    }
    download(new Blob([(await pdf.save()) as BlobPart], { type: 'application/pdf' }), `${doc.name}-print.pdf`);
  });

  return (
    <Dialog title="Print" onClose={onClose} wide>
      <div className="print-body">
        <div className="print-fields">
          <label className="field"><span>Print</span>
            <select aria-label="What to print" value={what} onChange={(e) => setWhat(e.target.value as What)}>
              <option value="page">This page</option>
              <option value="selection" disabled={!selection.length}>Selected objects</option>
              <option value="frames" disabled={!frames.length}>Each frame</option>
              <option value="pages" disabled={doc.pages.length < 2}>All pages</option>
            </select>
          </label>
          <label className="field"><span>Paper</span>
            <select aria-label="Paper size" value={o.paper} onChange={(e) => set({ paper: e.target.value as SheetName })}>
              {Object.entries(SHEETS).map(([id, [name, w, h]]) => <option key={id} value={id}>{`${name}, ${w} × ${h} mm`}</option>)}
            </select>
          </label>
          <label className="field"><span>Way up</span>
            <select aria-label="Orientation" value={o.orientation} onChange={(e) => set({ orientation: e.target.value as PrintOptions['orientation'] })}>
              <option value="auto">Automatic</option>
              <option value="portrait">Upright</option>
              <option value="landscape">Sideways</option>
            </select>
          </label>
          <label className="field"><span>Size</span>
            <select aria-label="Print scale" value={o.scale} onChange={(e) => set({ scale: e.target.value as PrintOptions['scale'] })}>
              <option value="fit">Fit to the sheet</option>
              <option value="percent">By percent</option>
            </select>
          </label>
          {o.scale === 'percent' && <>
            <label className="field"><span>Percent</span><input type="number" aria-label="Percent of true size" min={1} max={5000} value={o.percent} onChange={(e) => set({ percent: number(e.target.value, 1, 5000) })} /></label>
            <label className="field"><span>Overlap (mm)</span><input type="number" aria-label="Overlap between sheets" min={0} max={50} value={o.overlap} onChange={(e) => set({ overlap: number(e.target.value, 0, 50) })} /></label>
            <p className="hint">100% is true size. Larger than the paper is split over several sheets to join up.</p>
          </>}
          <label className="field"><span>Margin (mm)</span><input type="number" aria-label="Margin" min={0} max={50} value={o.margin} onChange={(e) => set({ margin: number(e.target.value, 0, 50) })} /></label>
          <label className="field"><span>Bleed (mm)</span><input type="number" aria-label="Bleed" min={0} max={10} value={o.bleed} onChange={(e) => set({ bleed: number(e.target.value, 0, 10) })} /></label>
          <label className="field"><span>Inks</span>
            <select aria-label="Inks" value={look.inks} onChange={(e) => setLook({ ...look, inks: e.target.value as Inks })}>
              <option value="colour">Colour</option>
              <option value="grey">Greyscale</option>
              <option value="plates">CMYK separations</option>
            </select>
          </label>
          <label className="field"><span>Sharpness</span>
            <select aria-label="Sharpness" value={dpi} onChange={(e) => setDpi(Number(e.target.value))}>
              <option value={150}>150 dpi</option>
              <option value={200}>200 dpi</option>
              <option value={300}>300 dpi</option>
            </select>
          </label>
          <label className="check"><input type="checkbox" checked={o.marks} onChange={(e) => set({ marks: e.target.checked })} />Crop and registration marks</label>
          <label className="check"><input type="checkbox" checked={look.labels} onChange={(e) => setLook({ ...look, labels: e.target.checked })} />Name and sheet number</label>
          <label className="check"><input type="checkbox" checked={look.mirror} onChange={(e) => setLook({ ...look, mirror: e.target.checked })} />Mirror (for transfers)</label>
          <label className="check"><input type="checkbox" checked={look.background} onChange={(e) => setLook({ ...look, background: e.target.checked })} />Page colour and paper pattern</label>
        </div>
        <div className="print-preview">
          <p className="hint" role="status">{problem || error || `${total} ${total === 1 ? 'sheet' : 'sheets'}${total > shown.length && shown.length ? `, first ${shown.length} shown` : ''}. Copies are chosen in your printer’s window.`}</p>
          <div className="print-sheets">{shown.map((src, i) => <img key={i} src={src} alt={`Sheet ${i + 1}`} />)}</div>
          <div className="print-buttons">
            <button type="button" className="btn" disabled={!jobs.length || busy} onClick={() => void savePdf()}>Save as PDF</button>
            <button type="button" className="btn primary" disabled={!jobs.length || busy} onClick={() => void print()}>{busy ? 'Preparing…' : 'Print now'}</button>
          </div>
        </div>
      </div>
    </Dialog>
  );
}
