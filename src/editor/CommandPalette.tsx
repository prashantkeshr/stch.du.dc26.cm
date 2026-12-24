import { useEffect, useRef, useState } from 'react';
import { searchCommands, type Searchable } from '../ui/search';

export interface Command extends Searchable { id: string; keys?: string; run: () => void }

export function CommandPalette({ commands, onClose }: { commands: Command[]; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const [query, setQuery] = useState('');
  const [index, setIndex] = useState(0);
  const found = searchCommands(commands, query);
  useEffect(() => { if (!ref.current!.open) ref.current!.showModal(); }, []);
  useEffect(() => { list.current?.children[index]?.scrollIntoView({ block: 'nearest' }); }, [index]);

  const run = (c: Command | undefined) => {
    if (!c) return;
    ref.current!.close();
    onClose();
    // After the dialog has handed focus back, so it does not stay on the button that opened it.
    setTimeout(() => {
      (document.activeElement as HTMLElement | null)?.blur();
      c.run();
    });
  };

  return (
    <dialog ref={ref} className="palette" aria-label="Commands" onClose={onClose} onClick={(e) => e.target === ref.current && onClose()}>
      <input
        autoFocus
        role="combobox"
        aria-label="Search commands"
        aria-expanded="true"
        aria-controls="command-list"
        aria-activedescendant={found[index] ? `cmd-${found[index].id}` : undefined}
        placeholder="Type what you want to do"
        value={query}
        onChange={(e) => { setQuery(e.target.value); setIndex(0); }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault();
            const n = found.length || 1;
            setIndex((index + (e.key === 'ArrowDown' ? 1 : n - 1)) % n);
          } else if (e.key === 'Enter') {
            e.preventDefault();
            run(found[index]);
          }
        }}
      />
      <ul ref={list} id="command-list" role="listbox">
        {found.map((c, i) => (
          <li key={c.id} id={`cmd-${c.id}`} role="option" aria-selected={i === index} onPointerMove={() => i !== index && setIndex(i)} onClick={() => run(c)}>
            <span>{c.title}</span>
            <small>{c.group}</small>
            {c.keys && <kbd>{c.keys}</kbd>}
          </li>
        ))}
      </ul>
      {!found.length && <p className="hint">Nothing matches “{query}”.</p>}
    </dialog>
  );
}
