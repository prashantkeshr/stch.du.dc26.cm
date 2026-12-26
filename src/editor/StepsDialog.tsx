// Every step that can be undone, newest first. Choosing one goes back to it.
import { describeStep } from '../model/history';
import { useEditor } from '../store/editor';
import { Dialog } from '../ui/controls';

export function StepsDialog({ onClose }: { onClose: () => void }) {
  const past = useEditor((s) => s.past);
  const doc = useEditor((s) => s.doc);
  const ahead = useEditor((s) => s.future.length);
  const go = (times: number, how: 'undo' | 'redo') => { for (let i = 0; i < times; i++) useEditor.getState()[how](); };
  return (
    <Dialog title="Undo history" onClose={onClose}>
      {ahead > 0 && <button type="button" className="btn" onClick={() => go(1, 'redo')}>Redo the next step ({ahead} undone)</button>}
      {past.length === 0 ? <p className="hint">Nothing to go back to yet.</p> : (
        <ol className="history">
          {past.map((step, i) => {
            const after = past[i + 1]?.doc ?? doc;
            return { i, text: describeStep(step.doc, after) };
          }).reverse().map(({ i, text }, n) => (
            <li key={i}><span>{text}{n === 0 ? ' (latest)' : ''}</span><button type="button" className="btn" aria-label={`Undo back to before: ${text}`} onClick={() => go(past.length - i, 'undo')}>Go back to before this</button></li>
          ))}
        </ol>
      )}
    </Dialog>
  );
}
