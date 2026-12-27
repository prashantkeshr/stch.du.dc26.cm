// Photoshop files: 8-bit RGB with plain layers. Groups, effects and text come in as their pixels.
import type { Blend } from './layers';
import type { Pixels } from './retouch';

export interface PsdLayer { name: string; x: number; y: number; opacity: number; visible: boolean; blend: Blend; pixels: Pixels }
export interface Psd { width: number; height: number; layers: PsdLayer[] }

const KEYS: Record<Blend, string> = { normal: 'norm', multiply: 'mul ', screen: 'scrn', overlay: 'over', darken: 'dark', lighten: 'lite',
  'color-dodge': 'div ', 'color-burn': 'idiv', 'hard-light': 'hLit', 'soft-light': 'sLit', difference: 'diff', exclusion: 'smud', hue: 'hue ', saturation: 'sat ', color: 'colr', luminosity: 'lum ' };
const IDS = [-1, 0, 1, 2], PLANE = [3, 0, 1, 2];
const MAX_SIDE = 8000, MAX_PIXELS = 100_000_000;

export function writePsd(width: number, height: number, layers: PsdLayer[], merged?: Pixels): Uint8Array<ArrayBuffer> {
  const size = 40 + layers.reduce((n, l) => n + 80 + l.name.length + 4 + l.pixels.width * l.pixels.height * 4 + 8, 0) + width * height * 4 + 2;
  const bytes = new Uint8Array(size + 64), view = new DataView(bytes.buffer);
  let at = 0;
  const u8 = (v: number) => { bytes[at++] = v; };
  const u16 = (v: number) => { view.setUint16(at, v); at += 2; };
  const i16 = (v: number) => { view.setInt16(at, v); at += 2; };
  const u32 = (v: number) => { view.setUint32(at, v); at += 4; };
  const i32 = (v: number) => { view.setInt32(at, v); at += 4; };
  const text = (s: string) => { for (const ch of s) u8(ch.charCodeAt(0)); };
  const plane = (p: Pixels, c: number) => { for (let i = 0; i < p.width * p.height; i++) u8(p.data[i * 4 + c]); };

  text('8BPS'); u16(1); at += 6; u16(4); u32(height); u32(width); u16(8); u16(3);
  u32(0); u32(0);
  const section = at; u32(0);
  const info = at; u32(0);
  u16(layers.length);
  for (const l of layers) {
    i32(l.y); i32(l.x); i32(l.y + l.pixels.height); i32(l.x + l.pixels.width);
    u16(4);
    for (const id of IDS) { i16(id); u32(2 + l.pixels.width * l.pixels.height); }
    text('8BIM'); text(KEYS[l.blend]); u8(Math.round(l.opacity * 255)); u8(0); u8(l.visible ? 0 : 2); u8(0);
    const name = l.name.replace(/[^\x20-\x7e]/g, '?').slice(0, 63);
    const padded = Math.ceil((name.length + 1) / 4) * 4;
    u32(8 + padded); u32(0); u32(0);
    const start = at; u8(name.length); text(name); at = start + padded;
  }
  for (const l of layers) for (const c of PLANE) { u16(0); plane(l.pixels, c); }
  if ((at - info) % 2) u8(0);
  view.setUint32(info, at - info - 4);
  u32(0);
  view.setUint32(section, at - section - 4);
  u16(0);
  const whole = merged ?? { data: new Uint8ClampedArray(width * height * 4), width, height };
  for (const c of [0, 1, 2, 3]) plane(whole, c);
  return bytes.slice(0, at);
}

export function readPsd(bytes: Uint8Array): Psd {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let at = 0;
  const need = (n: number) => { if (at + n > bytes.length) throw new Error('The PSD file is cut short.'); };
  const u8 = () => { need(1); return bytes[at++]; };
  const u16 = () => { need(2); at += 2; return view.getUint16(at - 2); };
  const i16 = () => { need(2); at += 2; return view.getInt16(at - 2); };
  const u32 = () => { need(4); at += 4; return view.getUint32(at - 4); };
  const i32 = () => { need(4); at += 4; return view.getInt32(at - 4); };
  const text = (n: number) => { need(n); return String.fromCharCode(...bytes.subarray(at, (at += n))); };

  if (bytes.length < 26 || text(4) !== '8BPS' || u16() !== 1) throw new Error('This is not a PSD file.');
  at += 6;
  u16();
  const height = u32(), width = u32(), depth = u16(), mode = u16();
  if (width > MAX_SIDE || height > MAX_SIDE) throw new Error('This PSD is too large to open here.');
  if (depth !== 8 || mode !== 3) throw new Error('Only 8-bit RGB PSD files can be opened.');
  for (let i = 0; i < 2; i++) { const n = u32(); at += n; }
  const layers: PsdLayer[] = [];
  const sectionLength = u32();
  if (sectionLength && u32()) {
    const count = Math.abs(i16());
    if (count > 200) throw new Error('This PSD has too many layers to open here.');
    let pixels = 0;
    const records = Array.from({ length: count }, () => {
      const top = i32(), left = i32(), bottom = i32(), right = i32();
      const channels = Array.from({ length: u16() }, () => ({ id: i16(), length: u32() }));
      text(4);
      const key = text(4), opacity = u8() / 255;
      u8();
      const hidden = !!(u8() & 2);
      u8();
      const extra = u32(), end = at + extra;
      const skipMask = u32(); at += skipMask;
      const skipRanges = u32(); at += skipRanges;
      const name = text(u8());
      at = end;
      const w = Math.max(0, right - left), h = Math.max(0, bottom - top);
      pixels += w * h;
      if (w > MAX_SIDE || h > MAX_SIDE || pixels > MAX_PIXELS) throw new Error('This PSD is too large to open here.');
      return { x: left, y: top, w, h, channels, name, opacity, visible: !hidden, blend: (Object.keys(KEYS) as Blend[]).find((b) => KEYS[b] === key) ?? 'normal' as Blend };
    });
    for (const r of records) {
      const data = new Uint8ClampedArray(r.w * r.h * 4);
      for (let i = 3; i < data.length; i += 4) data[i] = 255;
      for (const ch of r.channels) {
        const end = at + ch.length;
        const c = ch.id === -1 ? 3 : ch.id;
        if (c >= 0 && c < 4 && r.w && r.h) {
          const compression = u16();
          if (compression === 0) for (let i = 0; i < r.w * r.h; i++) data[i * 4 + c] = u8();
          else if (compression === 1) {
            const rows = Array.from({ length: r.h }, () => u16());
            rows.forEach((length, y) => {
              const stop = at + length;
              let x = 0;
              while (at < stop) {
                const n = u8();
                if (n < 128) for (let k = 0; k <= n; k++, x++) { const v = u8(); if (x < r.w) data[(y * r.w + x) * 4 + c] = v; }
                else if (n > 128) { const v = u8(); for (let k = 0; k < 257 - n; k++, x++) if (x < r.w) data[(y * r.w + x) * 4 + c] = v; }
              }
            });
          } else throw new Error('This PSD uses a compression that cannot be read here.');
        }
        at = end;
      }
      if (r.w && r.h) layers.push({ name: r.name || 'Layer', x: r.x, y: r.y, opacity: r.opacity, visible: r.visible, blend: r.blend, pixels: { data, width: r.w, height: r.h } });
    }
  }
  return { width, height, layers };
}
