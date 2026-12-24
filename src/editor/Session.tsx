// Comment pins, vote badges and the workshop card (timer and voting). None of these appear in exports.
import { useEffect, useState } from 'react';
import { Check, MessageSquare, Trash2, X } from 'lucide-react';
import { addVote, clearVotes, formatClock, tally } from '../model/session';
import { boundsOf } from '../model/tree';
import type { Comment } from '../model/types';
import { useEditor } from '../store/editor';
import { IconButton } from '../ui/controls';

const edit = (id: string, change: Partial<Comment> | null) => useEditor.getState().commit((p) => ({
  ...p, comments: change ? p.comments!.map((c) => (c.id === id ? { ...c, ...change } : c)) : p.comments!.filter((c) => c.id !== id),
}));

export function Pins() {
  const page = useEditor((s) => s.page());
  const view = useEditor((s) => s.view);
  const open = useEditor((s) => s.comment);
  const voting = useEditor((s) => s.voting);
  const at = (x: number, y: number) => ({ left: (x - view.x) * view.zoom, top: (y - view.y) * view.zoom });
  return (
    <>
      {(page.comments ?? []).map((c) => (
        <div key={c.id} className="pin-wrap" style={at(c.x, c.y)}>
          <button type="button" className={`pin${c.done ? ' done' : ''}`} aria-label={`Comment: ${c.text || 'empty'}`} onClick={() => useEditor.setState({ comment: open === c.id ? null : c.id })}>
            <MessageSquare size={13} aria-hidden />
          </button>
          {open === c.id && (
            <div className="note-card">
              <textarea aria-label="Comment text" autoFocus={!c.text} rows={3} defaultValue={c.text} placeholder="Write a comment…"
                onBlur={(e) => e.target.value !== c.text && edit(c.id, { text: e.target.value })} />
              <div>
                <IconButton icon={Check} label={c.done ? 'Reopen' : 'Resolve'} active={c.done} onClick={() => edit(c.id, { done: !c.done })} />
                <IconButton icon={Trash2} label="Delete comment" onClick={() => edit(c.id, null)} />
                <IconButton icon={X} label="Close comment" onClick={() => useEditor.setState({ comment: null })} />
              </div>
            </div>
          )}
        </div>
      ))}
      {Object.values(page.objects).filter((o) => o.visible && (o.votes || (voting && !o.conn && !o.children))).map((o) => {
        const b = boundsOf(page, o.id);
        return (
          <div key={o.id} className="votes" style={at(b.x + b.width, b.y)}>
            {voting && !!o.votes && <button type="button" aria-label={`Remove a vote from ${o.name}`} onClick={() => useEditor.getState().commit((p) => addVote(p, o.id, -1))}>−</button>}
            {voting ? <button type="button" className="count" aria-label={`Vote for ${o.name}`} onClick={() => useEditor.getState().commit((p) => addVote(p, o.id, 1))}>{o.votes ?? '+'}</button>
              : <span className="count" aria-label={`${o.votes} votes`}>{o.votes}</span>}
          </div>
        );
      })}
    </>
  );
}

export function Workshop({ onClose }: { onClose: () => void }) {
  const page = useEditor((s) => s.page());
  const voting = useEditor((s) => s.voting);
  const [minutes, setMinutes] = useState(5);
  const [end, setEnd] = useState<number | null>(null);
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!end) return;
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, [end]);
  useEffect(() => () => useEditor.setState({ voting: false }), []);
  const left = end ? Math.max(0, Math.ceil((end - now) / 1000)) : minutes * 60;
  const results = tally(page);
  return (
    <section className="workshop" aria-label="Workshop">
      <header><h3>Workshop</h3><IconButton icon={X} label="Close workshop" onClick={onClose} /></header>
      <div className="row">
        <strong className={`clock${end && !left ? ' up' : ''}`} role="timer">{end && !left ? 'Time is up' : formatClock(left)}</strong>
        <label>Minutes <input type="number" min={1} max={180} value={minutes} disabled={!!end} onChange={(e) => setMinutes(Math.min(180, Math.max(1, Number(e.target.value) || 1)))} /></label>
        <button type="button" className="btn" onClick={() => { setNow(Date.now()); setEnd(end ? null : Date.now() + minutes * 60_000); }}>{end ? 'Reset' : 'Start'}</button>
      </div>
      <label className="check"><input type="checkbox" checked={voting} onChange={(e) => useEditor.setState({ voting: e.target.checked, selection: [] })} />Voting: press + on anything</label>
      {results.length > 0 && (
        <>
          <ol>{results.map((r) => <li key={r.id}><span>{r.name}</span><b>{r.votes}</b></li>)}</ol>
          <button type="button" className="btn" onClick={() => useEditor.getState().commit(clearVotes)}>Clear votes</button>
        </>
      )}
    </section>
  );
}
