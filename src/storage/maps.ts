// Downloaded maps stay in the browser's own storage. The name avoids the prefix the app shell clears on update.
import { MAP_FILES, type MapKind } from '../model/mapData';

const open = () => caches.open('maps-v1');

export async function savedMap(kind: MapKind): Promise<string | null> {
  const hit = await (await open()).match(MAP_FILES[kind].url);
  return hit ? hit.text() : null;
}

export async function downloadMap(kind: MapKind, onBytes: (done: number) => void): Promise<string> {
  const { url } = MAP_FILES[kind];
  const res = await fetch(url, { referrerPolicy: 'no-referrer', credentials: 'omit' }).catch(() => null);
  if (!res?.ok || !res.body) throw new Error('The map could not be downloaded. Check your connection.');
  const parts: BlobPart[] = [];
  let done = 0;
  for (const reader = res.body.getReader(); ;) {
    const { value, done: finished } = await reader.read();
    if (finished) break;
    parts.push(value);
    onBytes((done += value.length));
  }
  const text = await new Blob(parts).text();
  await (await open()).put(url, new Response(text));
  return text;
}

export const removeMap = async (kind: MapKind) => void (await (await open()).delete(MAP_FILES[kind].url));
