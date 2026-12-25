// A whole board packed into the part of a link after "#". Browsers never send that part to any server.
import { deflateSync, Inflate, strFromU8, strToU8 } from 'fflate';

const b64 = (bytes: Uint8Array) => {
  let s = '';
  for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode(...bytes.subarray(i, i + 32768));
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const unb64 = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

async function keyFor(password: string, salt: Uint8Array) {
  const base = await crypto.subtle.importKey('raw', strToU8(password) as BufferSource, 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt: salt as BufferSource, iterations: 250_000, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

export const needsPassword = (code: string) => code.startsWith('e.');

export async function packShare(text: string, password = ''): Promise<string> {
  const packed = deflateSync(strToU8(text), { level: 9 });
  if (!password) return `p.${b64(packed)}`;
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const sealed = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await keyFor(password, salt), packed as BufferSource));
  const out = new Uint8Array(28 + sealed.length);
  out.set(salt);
  out.set(iv, 16);
  out.set(sealed, 28);
  return `e.${b64(out)}`;
}

/** Expands in small steps so a hostile link cannot fill memory. */
function inflate(bytes: Uint8Array, limit: number): string {
  const parts: Uint8Array[] = [];
  let total = 0, finished = false;
  const stream = new Inflate((chunk, last) => {
    total += chunk.length;
    if (total > limit) throw new RangeError('This shared board is too large to open.');
    parts.push(chunk);
    finished = last;
  });
  for (let i = 0; i < bytes.length; i += 4096) stream.push(bytes.subarray(i, i + 4096), i + 4096 >= bytes.length);
  if (!finished) throw new Error('cut short');
  const all = new Uint8Array(total);
  let at = 0;
  for (const p of parts) { all.set(p, at); at += p.length; }
  return strFromU8(all);
}

const BROKEN = 'This link is incomplete or damaged. Ask for it to be sent again.';

export async function unpackShare(code: string, password = '', limit = 60e6): Promise<string> {
  const kind = code.slice(0, 2);
  if (kind !== 'p.' && kind !== 'e.') throw new Error(BROKEN);
  let bytes: Uint8Array;
  try { bytes = unb64(code.slice(2)); } catch { throw new Error(BROKEN); }
  if (kind === 'e.') {
    try {
      const key = await keyFor(password, bytes.subarray(0, 16));
      bytes = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.subarray(16, 28) as BufferSource }, key, bytes.subarray(28) as BufferSource));
    } catch { throw new Error('That password does not open this link.'); }
  }
  try { return inflate(bytes, limit); } catch (e) { throw e instanceof RangeError && /too large/.test(e.message) ? e : new Error(BROKEN); }
}
