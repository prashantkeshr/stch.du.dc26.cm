import { useState } from 'react';
import { coloursOf } from '../model/photoColours';
import { db } from '../storage/db';
import { useEditor } from '../store/editor';
import { fail, toast } from '../ui/controls';

/** Reads the picture small, which is plenty for its main colours. */
async function read(id: string): Promise<string[]> {
  const row = await db.assets.get(id);
  if (!row) throw new Error('The picture file is missing.');
  const url = URL.createObjectURL(row.blob);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const scale = Math.min(1, 160 / Math.max(img.width || 160, img.height || 160));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round((img.width || 160) * scale));
    c.height = Math.max(1, Math.round((img.height || 160) * scale));
    const ctx = c.getContext('2d', { willReadFrequently: true })!;
    ctx.drawImage(img, 0, 0, c.width, c.height);
    return coloursOf(ctx.getImageData(0, 0, c.width, c.height).data);
  } finally { URL.revokeObjectURL(url); }
}

export function PictureColours({ id }: { id: string }) {
  const [found, setFound] = useState<{ id: string; colours: string[] }>();
  const take = (colour: string) => {
    useEditor.getState().setPen({ color: colour });
    let mine: unknown = [];
    try { mine = JSON.parse(localStorage.getItem('dsketch:swatches') ?? '[]'); } catch { /* start afresh */ }
    const list = Array.isArray(mine) ? mine : [];
    localStorage.setItem('dsketch:swatches', JSON.stringify([colour, ...list.filter((c) => c !== colour)].slice(0, 24)));
    toast(`${colour} is now your ink, and is kept with your saved colours.`);
  };
  return (
    <>
      <button type="button" className="btn" onClick={() => void read(id).then((colours) => setFound({ id, colours })).catch(fail)}>Colours from this picture</button>
      {found?.id === id && (
        <div className="swatches" role="group" aria-label="Picture colours">
          {found.colours.map((c) => <button key={c} type="button" className="swatch" style={{ background: c }} aria-label={`Use ${c}`} title={c} onClick={() => take(c)} />)}
        </div>
      )}
    </>
  );
}
