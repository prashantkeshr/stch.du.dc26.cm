import { Component, StrictMode, useEffect, useState, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/instrument-sans';
import '@fontsource-variable/instrument-sans/wght-italic.css';
import '@fontsource-variable/source-serif-4';
import '@fontsource-variable/space-grotesk';
import '@fontsource-variable/jetbrains-mono';
import '@fontsource-variable/caveat';
import './ui/app.css';
import { Dashboard } from './dashboard/Dashboard';
import { Editor } from './editor/Editor';
import { OpenShared } from './dashboard/OpenShared';
import { loadDoc } from './storage/db';
import { useEditor } from './store/editor';
import { fail, toast, Toasts, useTheme } from './ui/controls';
import { connectDiya } from './connect/diya';
import { applyLook, loadUi } from './ui/custom';
import { currentLang } from './model/packs';
import { firstMode, startTool } from './model/modes';

applyLook(loadUi());
connectDiya(toast);
// Loaded only when asked for, so English visitors do not carry the word list.
if (currentLang() === 'hi') void import('./ui/translate').then((m) => m.startHindi());

const shared = () => (location.hash.startsWith('#/s/') ? location.hash.slice(4) : null);
const route = () => /^#\/p\/([\w-]+)$/.exec(location.hash)?.[1] ?? null;

function App() {
  const [theme, setTheme] = useTheme();
  const [id, setId] = useState(route);
  const [code, setCode] = useState(shared);
  const [ready, setReady] = useState<{ id: string; rev: number } | null>(null);
  const [update, setUpdate] = useState<ServiceWorker | null>(null);

  useEffect(() => {
    const on = () => { setId(route()); setCode(shared()); };
    addEventListener('hashchange', on);
    return () => removeEventListener('hashchange', on);
  }, []);

  useEffect(() => {
    setReady(null);
    if (!id) return;
    let live = true;
    loadDoc(id).then(
      (r) => {
        if (!live) return;
        if (!r) { fail(new Error('That project is not stored in this browser.')); location.hash = '#/'; return; }
        const tool = sessionStorage.getItem('dsketch:tool');
        sessionStorage.removeItem('dsketch:tool');
        useEditor.getState().open(r.doc);
        const mode = loadUi().mode ?? firstMode(localStorage.getItem('dsketch:tour') === 'done');
        if (tool === 'pencil' || startTool(mode, r.doc.pages.every((p) => !p.order.length))) useEditor.getState().setTool('pencil');
        setReady({ id, rev: r.rev });
      },
      (e) => { if (live) { fail(e); location.hash = '#/'; } },
    );
    return () => { live = false; };
  }, [id]);

  useEffect(() => {
    if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
    void navigator.serviceWorker.register('./sw.js').then((reg) => {
      const watch = () => {
        const next = reg.installing;
        next?.addEventListener('statechange', () => next.state === 'installed' && navigator.serviceWorker.controller && setUpdate(next));
      };
      if (reg.waiting && navigator.serviceWorker.controller) setUpdate(reg.waiting);
      reg.addEventListener('updatefound', watch);
    });
    // Ask the browser not to evict projects under storage pressure.
    void navigator.storage?.persist?.();
  }, []);

  return (
    <>
      {code ? <OpenShared key={code} code={code} /> : !id ? (
        <Dashboard theme={theme} setTheme={setTheme} onOpen={(pid, tool) => {
          if (tool) sessionStorage.setItem('dsketch:tool', tool);
          location.hash = `#/p/${pid}`;
        }} />
      ) : ready?.id === id ? (
        <Editor key={ready.id} rev={ready.rev} theme={theme} setTheme={setTheme} onExit={() => (location.hash = '#/')} />
      ) : <p className="boot">Opening project…</p>}
      {update && (
        <div className="update">
          A new version is ready.
          <button type="button" className="btn primary" onClick={() => {
            navigator.serviceWorker.addEventListener('controllerchange', () => location.reload());
            update.postMessage('update');
          }}>Reload</button>
        </div>
      )}
      <Toasts />
    </>
  );
}

class Recover extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) { return { error }; }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="boot">
        <p>Something went wrong: {this.state.error.message}</p>
        <p>Your work is saved in this browser.</p>
        <button type="button" className="btn primary" onClick={() => { location.hash = '#/'; location.reload(); }}>Back to projects</button>
      </div>
    );
  }
}

createRoot(document.getElementById('root')!).render(<StrictMode><Recover><App /></Recover></StrictMode>);
