// Read-only client for the Senses static data (https://senses.dhurta.org). Nothing is ever uploaded.
const BASE = 'https://senses.dhurta.org/data/pb';
const CDN = 'https://cdn.pixabay.com/';
export const CHUNKS = 50;

export type MediaType = 'photo' | 'vector' | 'illustration';
export interface Media {
  id: string;
  title: string;
  type: MediaType;
  thumb: string;
  full: string;
  creator: string;
  tags: string[];
}

export const slugTag = (q: string) => q.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

type Raw = Record<string, unknown>;
const s = (v: unknown) => (typeof v === 'string' ? v : '');
const cdn = (v: unknown) => (s(v).startsWith(CDN) ? s(v) : '');

export function toMedia(raw: unknown): Media | null {
  const r = (raw ?? {}) as Raw;
  const type = r.type as MediaType;
  if (type !== 'photo' && type !== 'vector' && type !== 'illustration') return null;
  const data = (r.data ?? {}) as Raw;
  const small = cdn(r.thumbnail);
  if (!small) return null;
  const sized = (px: number) => small.replace(/_150(\.\w+)$/, `_${px}$1`);
  const thumb = cdn(r.previewUrl) || cdn(data.previewUrl) || sized(640);
  return {
    id: s(r.id),
    title: s(r.title).replace(/\s+[—-]\s+Free.*$/i, '') || 'Image',
    type,
    thumb,
    full: cdn(r.fullUrl) || cdn(data.fullUrl) || thumb,
    creator: s(r.creatorName),
    tags: Array.isArray(r.tags) ? r.tags.filter((t): t is string => typeof t === 'string') : [],
  };
}

async function json(url: string): Promise<unknown> {
  const res = await fetch(url);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Senses returned ${res.status}`);
  return res.json();
}

const list = (data: unknown): Media[] => {
  const items = Array.isArray(data) ? data : ((data as Raw | null)?.items as unknown[]) ?? [];
  return items.map(toMedia).filter((m): m is Media => !!m);
};

export const browse = async (chunk: number) => list(await json(`${BASE}/chunks/${chunk % CHUNKS}.json`));

/** Senses indexes by tag, so a search is a tag lookup; a phrase falls back to its words. */
export async function search(query: string): Promise<Media[]> {
  const slug = slugTag(query);
  if (!slug) return [];
  let found = list(await json(`${BASE}/tags/${slug}.json`));
  if (!found.length && slug.includes('-'))
    for (const word of slug.split('-')) {
      found = list(await json(`${BASE}/tags/${word}.json`));
      if (found.length) break;
    }
  return found;
}

export async function fetchImage(url: string): Promise<Blob> {
  if (!url.startsWith(CDN)) throw new Error('Unexpected image address.');
  const res = await fetch(url, { mode: 'cors', referrerPolicy: 'no-referrer', cache: 'reload' });
  if (!res.ok) throw new Error(`The image could not be downloaded (${res.status}).`);
  return res.blob();
}
