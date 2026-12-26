// A short line saying how the tool in hand works; it can be switched off for good.
import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { TOOL_HELP } from '../model/help';
import { useEditor } from '../store/editor';

const OFF = 'dsketch:hints';

export function ToolHint() {
  const tool = useEditor((s) => s.tool);
  const [shown, setShown] = useState<string | null>(null);
  const [off, setOff] = useState(() => localStorage.getItem(OFF) === 'off');
  useEffect(() => {
    setShown(TOOL_HELP[tool] ?? null);
    const t = window.setTimeout(() => setShown(null), 6000);
    return () => clearTimeout(t);
  }, [tool]);
  if (off || !shown) return null;
  return (
    <div className="tool-hint" role="note">
      <span>{shown}</span>
      <button type="button" aria-label="Turn off tool hints" title="Turn off tool hints" onClick={() => { localStorage.setItem(OFF, 'off'); setOff(true); }}><X size={14} aria-hidden /></button>
    </div>
  );
}
