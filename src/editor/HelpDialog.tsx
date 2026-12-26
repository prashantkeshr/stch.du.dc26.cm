// Searchable answers to "how do I…".
import { useState } from 'react';
import { HELP } from '../model/help';
import { Dialog } from '../ui/controls';

export function HelpDialog({ onClose }: { onClose: () => void }) {
  const [query, setQuery] = useState('');
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const found = HELP.filter(([title, how]) => words.every((w) => `${title} ${how}`.toLowerCase().includes(w)));
  return (
    <Dialog title="Help" onClose={onClose}>
      <input type="text" className="lib-search" aria-label="Search help" placeholder="Search help" autoFocus value={query} onChange={(e) => setQuery(e.target.value)} />
      <dl className="help">
        {found.map(([title, how]) => <div key={title}><dt>{title}</dt><dd>{how}</dd></div>)}
      </dl>
      {!found.length && <p className="hint">Nothing matches. Try one word, such as crop or export.</p>}
    </Dialog>
  );
}
