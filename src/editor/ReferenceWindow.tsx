// A picture that floats over the work to draw from. It is never saved into the project.
import { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { IconButton } from '../ui/controls';

export function ReferenceWindow({ onClose }: { onClose: () => void }) {
  const [url, setUrl] = useState('');
  const [at, setAt] = useState({ x: 80, y: 90 });
  const from = useRef<{ x: number; y: number } | null>(null);
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);
  return (
    <aside className="reference" aria-label="Reference picture" style={{ left: at.x, top: at.y }}>
      <header
        onPointerDown={(e) => {
          if ((e.target as HTMLElement).closest('button')) return;
          from.current = { x: e.clientX - at.x, y: e.clientY - at.y };
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => from.current && setAt({
          x: Math.max(0, Math.min(innerWidth - 80, e.clientX - from.current.x)),
          y: Math.max(0, Math.min(innerHeight - 40, e.clientY - from.current.y)),
        })}
        onPointerUp={() => { from.current = null; }}>
        <span>Reference</span>
        <IconButton icon={X} label="Close reference" onClick={onClose} />
      </header>
      {url ? <img src={url} alt="Reference" /> : <p className="hint">Choose a picture to draw from. It stays on this device.</p>}
      <input type="file" accept="image/png,image/jpeg,image/webp,image/avif,image/gif" aria-label="Reference file"
        onChange={(e) => { const f = e.target.files?.[0]; if (f) setUrl(URL.createObjectURL(f)); }} />
    </aside>
  );
}
