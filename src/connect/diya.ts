// Lets Diya Desktop, when it shows this site inside its chat, hand over files and get results back.
// Files move between the two windows on the user's computer; nothing is uploaded.

// The only pages listened to: the installed Diya app, and its local development copy
const DIYA = ['http://127.0.0.1:47615', 'http://localhost:5180', 'http://127.0.0.1:5180'];

let diya = '';

function listen(take: (files: File[]) => void): void {
  if (window.parent === window) return;
  window.addEventListener('message', (e) => {
    if (e.source !== window.parent || !DIYA.includes(e.origin) || e.data?.diya !== 'files') return;
    const files: File[] = Array.isArray(e.data.files) ? e.data.files.filter((f: unknown) => f instanceof File) : [];
    if (!files.length) return;
    diya = e.origin;
    take(files);
  });
  // A browser delivers each of these only if the parent really is that address
  for (const origin of DIYA) window.parent.postMessage({ diya: 'ready' }, origin);
}

/** Gives Diya a copy of a finished file, once it has handed one over. */
export function tellDiya(blob: Blob, name: string): void {
  if (diya) window.parent.postMessage({ diya: 'result', name, blob }, diya);
}

/** Places the files on the open canvas; on the project list it waits for a project to be opened. */
export function connectDiya(notify: (message: string) => void): void {
  let waiting: File[] = [];
  const place = () => {
    if (!waiting.length || !location.hash.startsWith('#/p/') || !document.querySelector('canvas, svg')) return false;
    const data = new DataTransfer();
    waiting.forEach((f) => data.items.add(f));
    waiting = [];
    // The editor already knows how to take pasted pictures and PDFs
    window.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data }));
    return true;
  };
  const soon = () => setTimeout(place, 800);
  window.addEventListener('hashchange', soon);
  listen((files) => {
    waiting = files;
    if (!location.hash.startsWith('#/p/')) notify('Open or create a project, and your file from Diya will be placed on it.');
    soon();
  });
}
