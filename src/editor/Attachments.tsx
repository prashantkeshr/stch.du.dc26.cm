// Buttons over linked objects and attached files, and the player for sound and video.
import { useEffect, useState } from 'react';
import { ExternalLink, FileDown, Play } from 'lucide-react';
import { download } from '../export/exporter';
import { boundsOf } from '../model/tree';
import { useEditor } from '../store/editor';
import { db } from '../storage/db';
import { Dialog, toast } from '../ui/controls';

export function Attachments() {
  const page = useEditor((s) => s.page());
  const view = useEditor((s) => s.view);
  const [playing, setPlaying] = useState<{ name: string; kind: string; url: string } | null>(null);
  useEffect(() => () => { if (playing) URL.revokeObjectURL(playing.url); }, [playing]);
  const open = async (id: string) => {
    const o = useEditor.getState().page().objects[id];
    const meta = useEditor.getState().doc.assets[o.assetId!];
    const row = await db.assets.get(o.assetId!);
    if (!row || !meta) return toast('The attached file is missing.');
    // Only sound and video are shown; every other file is handed to you as a download.
    if (o.media === 'file') return download(new Blob([row.blob], { type: 'application/octet-stream' }), meta.name);
    setPlaying({ name: meta.name, kind: o.media!, url: URL.createObjectURL(row.blob) });
  };
  return (
    <>
      {Object.values(page.objects).filter((o) => o.visible && (o.url || o.media)).map((o) => {
        const b = boundsOf(page, o.id);
        const at = { left: (b.x + b.width - view.x) * view.zoom, top: (b.y + b.height - view.y) * view.zoom };
        return o.media ? (
          <button key={o.id} type="button" className="badge" style={at} aria-label={o.media === 'file' ? `Download ${o.text?.content}` : `Play ${o.text?.content}`} title={o.media === 'file' ? 'Download' : 'Play'} onClick={() => void open(o.id)}>
            {o.media === 'file' ? <FileDown size={13} aria-hidden /> : <Play size={13} aria-hidden />}
          </button>
        ) : (
          <a key={o.id} className="badge" style={at} href={o.url} target="_blank" rel="noopener noreferrer" aria-label={`Open link ${o.url}`} title={o.url}>
            <ExternalLink size={13} aria-hidden />
          </a>
        );
      })}
      {playing && (
        <Dialog title={playing.name} onClose={() => setPlaying(null)}>
          {playing.kind === 'audio' ? <audio controls autoPlay src={playing.url} /> : <video controls autoPlay src={playing.url} />}
        </Dialog>
      )}
    </>
  );
}
