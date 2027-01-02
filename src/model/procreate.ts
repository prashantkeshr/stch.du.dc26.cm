// Procreate brushes are zip files; only the tip shape is read from them.
import { unzipSync } from 'fflate';

export function procreateShapes(bytes: Uint8Array): { name: string; png: Uint8Array }[] {
  const files = unzipSync(bytes, { filter: (f) => /(^|\/)Shape\.png$/.test(f.name) && f.originalSize < 8_000_000 });
  const found = Object.entries(files).slice(0, 12).map(([path, png]) => ({ name: path.split('/').slice(-2, -1)[0] ?? '', png }));
  if (!found.length) throw new Error('No brush shape was found in that Procreate file.');
  return found;
}
