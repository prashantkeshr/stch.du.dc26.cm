import { backupAll, restoreBackup } from '../export/backup';
import { useEffect, useRef, useState } from 'react';
import {
  Copy, Download, FileUp, HardDrive, Keyboard, Monitor, Moon, MoreHorizontal, Pencil, Search, Sun, Tag, Trash2,
} from 'lucide-react';
import { ShortcutsDialog } from '../editor/Editor';
import { download } from '../export/exporter';
import { importProject, toZipFile } from '../export/project';
import { collectPaint, db, deleteProject, duplicateProject, loadDoc, renameProject, saveDoc, storageEstimate, type ProjectRow } from '../storage/db';
import { Dialog, fail, IconButton, Item, Menu, toast, type ThemeName } from '../ui/controls';
import { PRESETS, TEMPLATES, type Preset, type Template } from './templates';
import PRODUCTS from '../products.json';

type Sort = 'updated' | 'created' | 'name';
const RECENT = 6, PAGE = 8;
const mb = (n: number) => (n > 1e9 ? `${(n / 1e9).toFixed(1)} GB` : `${(n / 1e6).toFixed(1)} MB`);

export function Dashboard({ onOpen, theme, setTheme }: {
  onOpen: (id: string, tool?: 'pencil') => void; theme: ThemeName; setTheme: (t: ThemeName) => void;
}) {
  const [projects, setProjects] = useState<ProjectRow[] | null>(null);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('All');
  const [sort, setSort] = useState<Sort>('updated');
  const [menu, setMenu] = useState<{ x: number; y: number; row: ProjectRow } | null>(null);
  const [asking, setAsking] = useState<{ kind: 'rename' | 'delete' | 'category'; row: ProjectRow } | null>(null);
  const [keys, setKeys] = useState(false);
  const [usage, setUsage] = useState<{ usage: number; quota: number } | null>(null);
  const [everything, setEverything] = useState(false);
  const work = useRef<HTMLElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const restore = useRef<HTMLInputElement>(null);

  const refresh = () =>
    db.projects.toArray().then(setProjects, (e) => { setProjects([]); fail(new Error(`Local storage is unavailable: ${e.message}`)); })
      .then(() => storageEstimate().then(setUsage));
  useEffect(() => { void refresh(); collectPaint().catch(() => {}); }, []);

  const start = async (item: Preset | Template) => {
    try {
      const doc = item.make();
      await saveDoc(doc, 0, '', item.category);
      onOpen(doc.id, 'tool' in item ? item.tool : undefined);
    } catch (e) { fail(e); }
  };

  const onImport = async (f: File) => {
    try {
      const { doc, missing } = await importProject(f);
      await saveDoc(doc, 0, '', 'Imported');
      if (missing) toast(`Opened, but ${missing} image ${missing === 1 ? 'file was' : 'files were'} missing from the project.`);
      onOpen(doc.id);
    } catch (e) { fail(e); }
  };

  const onBackup = async () => {
    try { download(await backupAll(), `dhurta-sketch-backup-${new Date().toISOString().slice(0, 10)}.zip`); }
    catch (e) { fail(e); }
  };
  const onRestore = async (f: File) => {
    try {
      const { restored, skipped } = await restoreBackup(f);
      await refresh();
      toast(`Restored ${restored} project${restored === 1 ? '' : 's'}${skipped ? `. ${skipped} already here or unreadable` : ''}.`);
    } catch (e) { fail(e); }
  };

  const categories = ['All', ...new Set((projects ?? []).map((p) => p.category))];
  const list = (projects ?? [])
    .filter((p) => (category === 'All' || p.category === category) && p.name.toLowerCase().includes(query.toLowerCase()))
    .sort((a, b) => (sort === 'name' ? a.name.localeCompare(b.name) : sort === 'created' ? b.createdAt - a.createdAt : b.updatedAt - a.updatedAt));

  // The latest work leads once there is some; everything saved sits above the footer.
  const startNew = (
    <>
        <section aria-labelledby="new">
          <h2 id="new">Start something</h2>
          <div className="sheets">
            {PRESETS.map((p) => (
              <button key={p.id} type="button" className="sheet" onClick={() => start(p)}>
                <span className="paper-slot">
                  <span className={`paper${p.w ? '' : ' endless'}`} style={p.w ? { aspectRatio: `${p.w} / ${p.h}`, [p.w >= p.h ? 'width' : 'height']: '100%' } : undefined} />
                </span>
                <strong>{p.title}</strong>
                <small>{p.note}</small>
              </button>
            ))}
          </div>
        </section>
        <section aria-labelledby="tpl">
          <h2 id="tpl">Templates</h2>
          <div className="templates">
            {TEMPLATES.map((t) => (
              <button key={t.id} type="button" onClick={() => start(t)}><strong>{t.title}</strong><small>{t.category}</small></button>
            ))}
          </div>
        </section>
    </>
  );
  const picture = (p: ProjectRow) => (p.thumb ? <img src={p.thumb} alt="" /> : <span>Empty</span>);
  const words = (p: ProjectRow) => <span><strong>{p.name}</strong><small>{p.category}, edited {new Date(p.updatedAt).toLocaleDateString()}</small></span>;

  const latest = [...(projects ?? [])].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, RECENT);
  const recent = (
    <section aria-labelledby="recent">
      <h2 id="recent">Recent</h2>
      <ul className="projects recent">
        {latest.map((p) => (
          <li key={p.id}>
            <button type="button" className="thumb" onClick={() => onOpen(p.id)} aria-label={`Continue ${p.name}`}>{picture(p)}</button>
            <div>{words(p)}</div>
          </li>
        ))}
      </ul>
      <button type="button" className="btn more" onClick={() => work.current?.scrollIntoView({ behavior: 'smooth' })}>Show more</button>
    </section>
  );
  const mine = (
      <section aria-labelledby="mine" ref={work}>
        <div className="list-head">
          <h2 id="mine">My work</h2>
          <span className="spacer" />
          <div className="search">
            <Search size={14} aria-hidden />
            <input aria-label="Search projects" placeholder="Search projects" value={query} onChange={(e) => setQuery(e.target.value)} />
          </div>
          <select aria-label="Category" value={category} onChange={(e) => setCategory(e.target.value)}>
            {categories.map((c) => <option key={c}>{c}</option>)}
          </select>
          <select aria-label="Sort by" value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
            <option value="updated">Last edited</option>
            <option value="created">Created</option>
            <option value="name">Name</option>
          </select>
        </div>
        {projects === null ? <p className="empty">Loading your projects…</p> : !projects.length ? (
          <p className="empty">No projects yet. Choose a sheet above, or open a .dsketch file. Everything stays in this browser.</p>
        ) : !list.length ? <p className="empty">No project matches that search.</p> : (
          <ul className="projects">
            {(everything ? list : list.slice(0, PAGE)).map((p) => (
              <li key={p.id}>
                <button type="button" className="thumb" onClick={() => onOpen(p.id)} aria-label={`Open ${p.name}`}>
                  {picture(p)}
                </button>
                <div>
                  {words(p)}
                  <IconButton icon={MoreHorizontal} label={`Options for ${p.name}`} onClick={(e) => setMenu({ x: e.clientX, y: e.clientY, row: p })} />
                </div>
              </li>
            ))}
          </ul>
        )}
        {list.length > PAGE && (
          <button type="button" className="btn more" aria-expanded={everything} onClick={() => setEverything(!everything)}>
            {everything ? 'Show fewer' : `Show more (${list.length - PAGE})`}
          </button>
        )}
      </section>
  );

  return (
    <div className="dashboard">
      <header className="dash-head">
        <img src="./logo.png" alt="" width={44} height={44} />
        <div className="wordmark">
          <h1>Dhurta <span>Sketch</span></h1>
          <p>One canvas. Every creative possibility.</p>
        </div>
        <span className="spacer" />
        <IconButton icon={Keyboard} label="Keyboard shortcuts" onClick={() => setKeys(true)} />
        <IconButton icon={theme === 'light' ? Sun : theme === 'dark' ? Moon : Monitor} label={`Theme: ${theme}`}
          onClick={() => setTheme(theme === 'system' ? 'light' : theme === 'light' ? 'dark' : 'system')} />
        <button type="button" className="btn" onClick={() => file.current?.click()}><FileUp size={15} aria-hidden />Open file</button>
        <input ref={file} type="file" hidden accept=".json,.zip" onChange={(e) => { const f = e.target.files?.[0]; if (f) void onImport(f); e.target.value = ''; }} />
      </header>

      {projects?.length ? recent : null}
      {startNew}
      {mine}

      <footer>
        <HardDrive size={14} aria-hidden />
        <span>
          {usage ? `${mb(usage.usage)} used of about ${mb(usage.quota)} available in this browser. ` : ''}
          Clearing site data deletes projects, so download copies you care about.
        </span>
        <span className="spacer" />
        <button type="button" className="btn" onClick={() => void onBackup()}>Back up all</button>
        <button type="button" className="btn" onClick={() => restore.current?.click()}>Restore backup</button>
        <input ref={restore} type="file" hidden accept=".zip,application/zip" onChange={(e) => { const f = e.target.files?.[0]; if (f) void onRestore(f); e.target.value = ''; }} />
      </footer>
      <nav className="about-links" aria-label="About Dhurta Sketch">
        {[['online-sketchpad', 'Sketchpad'], ['photo-editor', 'Photo editor'], ['diagram-maker', 'Diagrams'], ['vector-design', 'Vector design'], ['help', 'Help'], ['privacy', 'Privacy']]
          .map(([slug, name]) => <a key={slug} href={`./${slug}/`}>{name}</a>)}
      </nav>
      <nav className="about-links" aria-label="More from Dhurta">
        {PRODUCTS.map(([name, url]) => <a key={url} href={url} aria-current={name === 'Sketch' ? 'true' : undefined}>{name}</a>)}
        <a href="mailto:contact@dhurta.org">contact@dhurta.org</a>
      </nav>

      {menu && (
        <Menu at={menu} onClose={() => setMenu(null)}>
          <Item icon={Pencil} label="Rename" onClick={() => setAsking({ kind: 'rename', row: menu.row })} />
          <Item icon={Tag} label="Set category" onClick={() => setAsking({ kind: 'category', row: menu.row })} />
          <Item icon={Copy} label="Duplicate" onClick={async () => { await duplicateProject(menu.row.id); void refresh(); }} />
          <Item icon={Download} label="Download (.zip)" onClick={async () => {
            const d = await loadDoc(menu.row.id);
            if (d) download(await toZipFile(d.doc), `${d.doc.name}.dsketch.zip`);
          }} />
          <hr />
          <Item icon={Trash2} label="Delete" onClick={() => setAsking({ kind: 'delete', row: menu.row })} />
        </Menu>
      )}
      {asking && (
        <Dialog title={asking.kind === 'delete' ? `Delete “${asking.row.name}”?` : asking.kind === 'rename' ? 'Rename project' : 'Set category'} onClose={() => setAsking(null)}>
          <form onSubmit={async (e) => {
            e.preventDefault();
            const value = String(new FormData(e.currentTarget).get('value') ?? '').trim();
            try {
              if (asking.kind === 'delete') await deleteProject(asking.row.id);
              else if (value && asking.kind === 'rename') await renameProject(asking.row.id, value);
              else if (value) await db.projects.update(asking.row.id, { category: value });
            } catch (err) { fail(err); }
            setAsking(null);
            void refresh();
          }}>
            {asking.kind === 'delete'
              ? <p>The project and its version history are removed from this browser. This cannot be undone.</p>
              : <input name="value" autoFocus aria-label={asking.kind === 'rename' ? 'Name' : 'Category'} defaultValue={asking.kind === 'rename' ? asking.row.name : asking.row.category} />}
            <button type="submit" className={`btn block ${asking.kind === 'delete' ? 'danger' : 'primary'}`}>
              {asking.kind === 'delete' ? 'Delete project' : 'Save'}
            </button>
          </form>
        </Dialog>
      )}
      {keys && <ShortcutsDialog onClose={() => setKeys(false)} />}
    </div>
  );
}
