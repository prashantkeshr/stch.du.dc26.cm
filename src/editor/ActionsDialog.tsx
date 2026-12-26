// Record the changes made to one object, then repeat them on others.
import { useState } from 'react';
import { cleanAction, recordAction, type Action } from '../model/actions';
import type { Obj } from '../model/types';
import { useEditor } from '../store/editor';
import { Dialog, toast } from '../ui/controls';
import { playAction } from './studioActions';

const KEY = 'dsketch:actions';
export function loadActions(): Action[] {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(raw) ? raw.map(cleanAction).filter((a): a is Action => !!a).slice(0, 40) : [];
  } catch { return []; }
}
export const saveActions = (list: Action[]) => localStorage.setItem(KEY, JSON.stringify(list.slice(0, 40)));

/** The object being recorded; kept while the window is closed so it can be edited. */
let recording: Obj | null = null;

export function ActionsDialog({ onClose }: { onClose: () => void }) {
  const [list, setList] = useState(loadActions);
  const [on, setOn] = useState(!!recording);
  const keep = (next: Action[]) => { saveActions(next); setList(next); };
  const start = () => {
    const s = useEditor.getState();
    const o = s.page().objects[s.selection[0]];
    if (!o) return toast('Select one object to record from.');
    recording = o;
    setOn(true);
    toast('Recording. Change the object, then open Actions and choose Stop.');
    onClose();
  };
  const stop = () => {
    const after = recording && useEditor.getState().page().objects[recording.id];
    const made = recording && after ? recordAction(`Action ${list.length + 1}`, recording, after) : null;
    recording = null;
    setOn(false);
    if (made) keep([...list, made]);
    else toast('Nothing changed, so nothing was recorded.');
  };
  return (
    <Dialog title="Actions" onClose={onClose}>
      <button type="button" className="btn on" onClick={on ? stop : start}>{on ? 'Stop and save' : 'Record from the selected object'}</button>
      {list.length === 0 ? <p className="hint">An action remembers colour, line, shadow, size, turn and movement.</p> : (
        <ol className="history">
          {list.map((a, i) => (
            <li key={i}>
              <span>{a.name}</span>
              <button type="button" className="btn" aria-label={`Run ${a.name}`} onClick={() => { playAction(a); onClose(); }}>Run</button>
              <button type="button" className="btn" aria-label={`Delete ${a.name}`} onClick={() => keep(list.filter((_, j) => j !== i))}>Delete</button>
            </li>
          ))}
        </ol>
      )}
    </Dialog>
  );
}
