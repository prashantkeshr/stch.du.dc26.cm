import { useState } from 'react';
import { findCount, replaceAll } from '../model/textops';
import { useEditor } from '../store/editor';
import { Dialog, toast } from '../ui/controls';

export function FindDialog({ onClose }: { onClose: () => void }) {
  const [find, setFind] = useState('');
  const [put, setPut] = useState('');
  const [matchCase, setMatchCase] = useState(false);
  const page = useEditor((s) => s.page());
  const count = findCount([page], find, matchCase);
  return (
    <Dialog title="Find and replace" onClose={onClose}>
      <label className="field"><span>Find</span><input aria-label="Find" value={find} onChange={(e) => setFind(e.target.value)} /></label>
      <label className="field"><span>Replace with</span><input aria-label="Replace with" value={put} onChange={(e) => setPut(e.target.value)} /></label>
      <label className="check"><input type="checkbox" checked={matchCase} onChange={(e) => setMatchCase(e.target.checked)} />Match capitals</label>
      <p className="hint" role="status">{find ? `${count} on this page` : 'Searches the text on this page.'}</p>
      <button type="button" className="btn primary block" disabled={!count} onClick={() => { useEditor.getState().commit((p) => replaceAll(p, find, put, matchCase)); toast(`Replaced ${count}.`); }}>Replace all</button>
    </Dialog>
  );
}
