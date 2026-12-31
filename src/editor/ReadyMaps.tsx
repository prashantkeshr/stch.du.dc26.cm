// Ready-made maps: download once on request, then pick what to put on the board.
import { useEffect, useState } from 'react';
import { geoObjects } from '../model/geo';
import { cutMap, MAP_FILES, mapChoices, type MapKind } from '../model/mapData';
import { downloadMap, removeMap, savedMap } from '../storage/maps';
import { fail } from '../ui/controls';
import { viewCenter } from './Canvas';
import { place } from './shapeActions';

const mb = (bytes: number) => `${(bytes / 1_000_000).toFixed(1)} MB`;

function ReadyMap({ kind, onAdded }: { kind: MapKind; onAdded: () => void }) {
  const file = MAP_FILES[kind];
  const [source, setSource] = useState<string | null>(null);
  const [choices, setChoices] = useState<string[]>([]);
  const [choice, setChoice] = useState('');
  const [done, setDone] = useState<number | null>(null);
  // Reading a kept map takes a moment; offering the download meanwhile would be wrong.
  const [checking, setChecking] = useState(true);

  const use = (text: string | null) => {
    const list = text ? mapChoices(kind, text) : [];
    setSource(text);
    setChoices(list);
    setChoice(list[0] ?? '');
  };
  useEffect(() => { savedMap(kind).then(use).catch(() => {}).finally(() => setChecking(false)); }, [kind]);

  const download = async () => {
    setDone(0);
    try { use(await downloadMap(kind, setDone)); } catch (e) { fail(e); }
    setDone(null);
  };
  const add = () => {
    try {
      const c = viewCenter();
      place(geoObjects(cutMap(kind, source!, choice), { x: c.x - 400, y: c.y - 250 }), choice);
      onAdded();
    } catch (e) { fail(e); }
  };

  if (checking) return <p className="hint">Looking on this device…</p>;
  if (!source) return (
    <div className="btn-row">
      <button type="button" className="btn" disabled={done !== null} onClick={download}>
        {done === null ? `Download ${file.title} (${mb(file.bytes)})` : `Downloading… ${mb(done)}`}
      </button>
    </div>
  );
  return (
    <div className="btn-row">
      <select aria-label={`Choose from ${file.title}`} value={choice} onChange={(e) => setChoice(e.target.value)}>
        {choices.map((c) => <option key={c} value={c}>{c}</option>)}
      </select>
      <button type="button" className="btn" onClick={add}>Add to board</button>
      <button type="button" className="btn" aria-label={`Remove ${file.title} from this device`} onClick={() => removeMap(kind).then(() => use(null)).catch(fail)}>Remove</button>
    </div>
  );
}

export function ReadyMaps({ onAdded }: { onAdded: () => void }) {
  return (
    <>
      <h3 className="check-head">Ready-made maps</h3>
      <ReadyMap kind="countries" onAdded={onAdded} />
      <ReadyMap kind="states" onAdded={onAdded} />
      <p className="hint">Downloaded from Natural Earth on GitHub only when you ask, then kept on this device. States of India, Pakistan and China are left out; open your own GeoJSON for those. Check borders before you publish a map.</p>
    </>
  );
}
