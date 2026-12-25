// Share a board as a link, a QR code or a file. Nothing is uploaded: the board travels inside the link.
import { Copy, FileDown, Mail, MessageCircle, Send, Share2 } from 'lucide-react';
import qrcode from 'qrcode-generator';
import { useEffect, useMemo, useState } from 'react';
import { download } from '../export/exporter';
import { toJsonFile, toZipFile } from '../export/project';
import { packShare } from '../export/share';
import { useEditor } from '../store/editor';
import { Dialog, fail, toast } from '../ui/controls';

/** Longest link a QR code can hold. */
const QR_MAX = 2900;
const LINK_MAX = 1_500_000;

export function ShareDialog({ onClose }: { onClose: () => void }) {
  const [pictures, setPictures] = useState(true);
  const [password, setPassword] = useState('');
  const [link, setLink] = useState<string | null>(null);
  const hasPictures = useEditor((s) => Object.keys(s.doc.assets).length > 0);

  useEffect(() => {
    let live = true;
    setLink(null);
    // Waits for typing in the password box to pause.
    const timer = setTimeout(async () => {
      try {
        const data = JSON.parse(await (await toJsonFile(useEditor.getState().doc)).text());
        if (!pictures) data.assetData = {};
        const code = await packShare(JSON.stringify(data), password);
        if (live) setLink(`${location.origin}${location.pathname}#/s/${code}`);
      } catch (e) { fail(e); }
    }, 300);
    return () => { live = false; clearTimeout(timer); };
  }, [pictures, password]);

  const qr = useMemo(() => {
    if (!link || link.length > QR_MAX) return null;
    const code = qrcode(0, 'L');
    code.addData(link);
    code.make();
    return code.createDataURL(4, 12);
  }, [link]);

  const name = useEditor.getState().doc.name;
  const usable = !!link && link.length <= LINK_MAX;
  const send = (to: string) => open(to, '_blank', 'noopener,noreferrer');
  const nativeShare = async () => {
    try { await navigator.share({ title: name, url: link! }); } catch (e) { if ((e as Error).name !== 'AbortError') fail(e); }
  };
  const sendFile = async () => {
    try {
      const file = new File([await toZipFile(useEditor.getState().doc)], `${name}.dsketch.zip`, { type: 'application/zip' });
      if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], title: name });
      else download(file, file.name);
    } catch (e) { if ((e as Error).name !== 'AbortError') fail(e); }
  };

  return (
    <Dialog title="Share" onClose={onClose}>
      <p className="hint">The board is packed into the link itself, and nothing is uploaded. Anyone who has the link can open a copy, so add a password for private work.</p>
      {hasPictures && <label className="check"><input type="checkbox" checked={pictures} onChange={(e) => setPictures(e.target.checked)} />Include pictures and files (longer link)</label>}
      <label className="field"><span>Password</span><input type="text" autoComplete="off" placeholder="Optional" value={password} onChange={(e) => setPassword(e.target.value)} /></label>
      <p className="hint" role="status">
        {!link ? 'Preparing the link…'
          : !usable ? 'This board is too big for a link. Send it as a file below.'
          : link.length > 8000 ? `Link ready, ${Math.ceil(link.length / 1000)} thousand characters. Some chat apps cut long links, so a file is safer.`
          : 'Link ready.'}
      </p>
      {qr && <img className="qr" src={qr} alt="QR code that opens this board" />}
      {usable && !qr && <p className="hint">Too much on this board for a QR code, which holds only small drawings.</p>}
      <div className="share-grid">
        <button type="button" className="btn primary" disabled={!usable} onClick={async () => { try { await navigator.clipboard.writeText(link!); toast('Link copied.'); } catch { fail(new Error('The browser did not allow copying.')); } }}><Copy size={15} aria-hidden /> Copy link</button>
        {'share' in navigator && <button type="button" className="btn" disabled={!usable} onClick={nativeShare}><Share2 size={15} aria-hidden /> Other apps</button>}
        <button type="button" className="btn" disabled={!usable || link!.length > 60000} onClick={() => send(`https://wa.me/?text=${encodeURIComponent(link!)}`)}><MessageCircle size={15} aria-hidden /> WhatsApp</button>
        <button type="button" className="btn" disabled={!usable || link!.length > 4000} onClick={() => send(`https://t.me/share/url?url=${encodeURIComponent(link!)}`)}><Send size={15} aria-hidden /> Telegram</button>
        <button type="button" className="btn" disabled={!usable || link!.length > 8000} onClick={() => send(`mailto:?subject=${encodeURIComponent(name)}&body=${encodeURIComponent(link!)}`)}><Mail size={15} aria-hidden /> Email</button>
        <button type="button" className="btn" onClick={sendFile}><FileDown size={15} aria-hidden /> Send as file</button>
      </div>
    </Dialog>
  );
}
