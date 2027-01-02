import { useMemo } from 'react';
import { boardTips, fitSize, FONT_PAIRS, pairFonts } from '../model/advice';
import { measurer, textHeight } from '../render/text';
import * as cmd from '../store/commands';
import { useEditor } from '../store/editor';
import { Dialog, toast } from '../ui/controls';
import { SpellCheck } from './SpellCheck';

export function BoardCheck({ onClose }: { onClose: () => void }) {
  const page = useEditor((s) => s.page());
  const selection = useEditor((s) => s.selection);
  const tips = useMemo(() => boardTips(page), [page]);
  const commit = useEditor((s) => s.commit);
  const boxed = selection.map((id) => page.objects[id]).filter((o) => o?.text?.content);

  const fixAll = () => commit((p) => tips.reduce((next, t) => t.fix(next), p));
  const fit = () => commit((p) => cmd.patch(p, boxed.map((o) => o.id), (o) => {
    const text = { ...o.text!, size: fitSize(o.text!, Math.max(20, o.width - (o.type === 'text' ? 0 : 16)), Math.max(12, o.height - (o.type === 'text' ? 0 : 12)), measurer) };
    return o.type === 'text' ? { text, height: textHeight(text, o.width) } : { text };
  }));

  return (
    <Dialog title="Check board" onClose={onClose}>
      {tips.length ? (
        <>
          <ul className="tips-list">
            {tips.map((t, i) => (
              <li key={`${t.kind}-${t.id}-${i}`}>
                <button type="button" className="link" onClick={() => useEditor.getState().select([t.id])}>{t.message}</button>
                <button type="button" className="btn" onClick={() => commit(t.fix)}>Fix</button>
              </li>
            ))}
          </ul>
          <button type="button" className="btn primary block" onClick={fixAll}>Fix all {tips.length}</button>
        </>
      ) : <p className="hint">No alignment, readability or writing problems found on this page.</p>}
      <SpellCheck />
      <h3 className="check-head">Font pairs</h3>
      <div className="btn-row pairs">
        {FONT_PAIRS.map(([name, heading, body]) => (
          <button key={name} type="button" className="btn" style={{ fontFamily: `"${heading}"` }} onClick={() => { commit((p) => pairFonts(p, heading, body)); toast(`${name} pair applied. Undo brings the old fonts back.`); }}>{name}</button>
        ))}
      </div>
      <h3 className="check-head">Fit text</h3>
      <button type="button" className="btn" disabled={!boxed.length} onClick={fit}>Size words to fill the selected box</button>
    </Dialog>
  );
}
