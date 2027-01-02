import { useEffect, useMemo, useState } from 'react';
import { shiftRuns } from '../model/runs';
import { expandDictionary, misspelt, suggest, type Words } from '../model/spell';
import { textHeight } from '../render/text';
import * as cmd from '../store/commands';
import { useEditor } from '../store/editor';
import affUrl from '../../node_modules/dictionary-en-gb/index.aff?url';
import dicUrl from '../../node_modules/dictionary-en-gb/index.dic?url';

const ON = 'dsketch:spell', MINE = 'dsketch:words';
const mine = (): string[] => { try { return JSON.parse(localStorage.getItem(MINE) ?? '[]') as string[]; } catch { return []; } };

let loaded: Promise<Words> | null = null;
/** Fetched the first time it is wanted, then kept for the visit. */
const load = () => (loaded ??= Promise.all([affUrl, dicUrl].map(async (url) => {
  const r = await fetch(url);
  if (!r.ok) throw new Error('missing');
  return r.text();
})).then(([aff, dic]) => expandDictionary(aff, dic)).catch((e: unknown) => { loaded = null; throw e; }));

export function SpellCheck() {
  const page = useEditor((s) => s.page());
  const commit = useEditor((s) => s.commit);
  const [on, setOn] = useState(() => localStorage.getItem(ON) === '1');
  const [words, setWords] = useState<Words | null>(null);
  const [failed, setFailed] = useState(false);
  const [ignored, setIgnored] = useState(mine);
  useEffect(() => {
    if (!on || words) return;
    load().then((w) => { localStorage.setItem(ON, '1'); setWords(w); }, () => { setFailed(true); setOn(false); });
  }, [on, words]);
  const slips = useMemo(() => {
    if (!words) return [];
    return Object.values(page.objects)
      .filter((o) => o.visible && !o.locked && o.text?.content)
      .flatMap((o) => misspelt(o.text!.content, words).map((m) => ({ ...m, id: o.id })))
      .filter((m) => !ignored.includes(m.word.toLowerCase()))
      .slice(0, 30)
      .map((m) => ({ ...m, ideas: suggest(m.word, words) }));
  }, [page, words, ignored]);

  const replace = (id: string, at: number, word: string, by: string) => commit((p) => cmd.patch(p, [id], (o) => {
    const before = o.text!.content, after = before.slice(0, at) + by + before.slice(at + word.length);
    const text = { ...o.text!, content: after, runs: shiftRuns(o.text!.runs, before, after) };
    return o.type === 'text' ? { text, height: textHeight(text, o.width) } : { text };
  }));
  const ignore = (word: string) => {
    const next = [...ignored, word.toLowerCase()];
    localStorage.setItem(MINE, JSON.stringify(next.slice(-500)));
    setIgnored(next);
  };

  return (
    <>
      <h3 className="check-head">Spelling</h3>
      {!on && (
        <>
          <button type="button" className="btn" onClick={() => { setFailed(false); setOn(true); }}>Check spelling (English)</button>
          <p className="hint">{failed ? 'The word list could not be downloaded. Check the connection and try again.' : 'The first time, this downloads a 0.6 MB word list. Your words stay on this device.'}</p>
        </>
      )}
      {on && !words && <p className="hint">Getting the word list…</p>}
      {words && !slips.length && <p className="hint">No spelling mistakes found on this page.</p>}
      {slips.length > 0 && (
        <ul className="tips-list">
          {slips.map((s) => (
            <li key={`${s.id}-${s.at}`}>
              <button type="button" className="link" onClick={() => useEditor.getState().select([s.id])}>{s.word}</button>
              <span className="btn-row">
                {s.ideas.map((idea) => <button key={idea} type="button" className="btn" onClick={() => replace(s.id, s.at, s.word, idea)}>{idea}</button>)}
                <button type="button" className="btn" onClick={() => ignore(s.word)} aria-label={`Ignore ${s.word}`}>Ignore</button>
              </span>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
