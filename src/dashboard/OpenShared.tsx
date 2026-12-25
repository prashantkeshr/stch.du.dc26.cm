import { useState } from 'react';
import { importProject } from '../export/project';
import { needsPassword, unpackShare } from '../export/share';
import { saveDoc } from '../storage/db';
import { fail } from '../ui/controls';

/** A shared link never changes anything until the person asks for a copy. */
export function OpenShared({ code }: { code: string }) {
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const locked = needsPassword(code);
  const open = async () => {
    setBusy(true);
    try {
      const { doc, missing } = await importProject(new Blob([await unpackShare(code, password)]));
      await saveDoc(doc, 0, '', 'Imported');
      if (missing) fail(new Error(`${missing} picture or file was not included in the link.`));
      // Replaces the long link in the history.
      location.replace(`#/p/${doc.id}`);
    } catch (e) { fail(e); setBusy(false); }
  };
  return (
    <form className="boot shared" onSubmit={(e) => { e.preventDefault(); void open(); }}>
      <h2>Someone shared a board with you</h2>
      <p>Opening it saves your own copy in this browser.</p>
      {locked && <input type="text" aria-label="Password" placeholder="Password" autoComplete="off" value={password} onChange={(e) => setPassword(e.target.value)} />}
      <button type="submit" className="btn primary" disabled={busy || (locked && !password)}>{busy ? 'Opening…' : 'Open a copy'}</button>
      <a href="#/">Not now</a>
    </form>
  );
}
