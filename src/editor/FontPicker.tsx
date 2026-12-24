import { useState } from 'react';
import { FONTS } from '../model/factory';
import { useEditor } from '../store/editor';
import { addFont, canListSystemFonts, loadFonts, projectFonts, systemFonts } from '../storage/fonts';
import { fail, toast } from '../ui/controls';

let system: string[] = [];

/** Font list with the bundled fonts, any added to this project, and the computer's own. */
export function FontPicker({ value, onChange, label = 'Font family' }: { value: string; onChange: (font: string) => void; label?: string }) {
  const doc = useEditor((s) => s.doc);
  const [own, setOwn] = useState(system);
  const added = projectFonts(doc).map((f) => f.name);
  const known = [...FONTS, ...added, ...own];
  const pick = async (font: string) => {
    if (font === '+system') {
      try { system = await systemFonts(); setOwn(system); if (!system.length) toast('No other fonts were shared by the browser.'); }
      catch { toast('The browser did not give access to your fonts.'); }
      return;
    }
    // Measure with the real font, not the fallback.
    await document.fonts.load(`16px "${font}"`).catch(() => {});
    onChange(font);
  };
  return (
    <div className="font-picker">
      <select aria-label={label} value={value} onChange={(e) => void pick(e.target.value)}>
        {!known.includes(value) && <option value={value}>{value}{value ? '' : 'Mixed'}</option>}
        {FONTS.map((f) => <option key={f} value={f}>{f.replace(' Variable', '')}</option>)}
        {added.length > 0 && <optgroup label="Added to this project">{added.map((f) => <option key={f}>{f}</option>)}</optgroup>}
        {own.length > 0 && <optgroup label="On this computer">{own.map((f) => <option key={f}>{f}</option>)}</optgroup>}
        {canListSystemFonts() && !own.length && <option value="+system">Show my computer’s fonts…</option>}
      </select>
    </div>
  );
}

export function AddFontButton({ onAdded }: { onAdded: (font: string) => void }) {
  return (
    <label className="btn file-btn">
      Add a font file
      <input type="file" accept=".ttf,.otf,.woff,.woff2" hidden onChange={async (e) => {
        const file = e.target.files?.[0];
        e.target.value = '';
        if (!file) return;
        try {
          const meta = await addFont(file);
          useEditor.getState().commitDoc((d) => ({ ...d, assets: { ...d.assets, [meta.id]: meta } }));
          await loadFonts(useEditor.getState().doc);
          onAdded(meta.name);
        } catch (err) { fail(err); }
      }} />
    </label>
  );
}
