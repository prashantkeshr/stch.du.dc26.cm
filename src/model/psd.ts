// Photoshop files: 8-bit RGB layers with their folders and masks. Level type layers keep their words;
// effects, and type that is turned or warped, come in as their pixels.
import type { Blend } from './layers';
import type { Pixels } from './retouch';

export interface PsdLayer { name: string; x: number; y: number; opacity: number; visible: boolean; blend: Blend; pixels: Pixels; /** folder it sits in */ group?: string; /** only alpha is read, the same size as the layer */ mask?: Pixels; /** set for a level type layer, which can then be edited */ text?: PsdText }
export interface PsdText { content: string; size: number; color: string; align: 'left' | 'center' | 'right' | 'justify' }
export interface Psd { width: number; height: number; layers: PsdLayer[] }

const KEYS: Record<Blend, string> = { normal: 'norm', multiply: 'mul ', screen: 'scrn', overlay: 'over', darken: 'dark', lighten: 'lite',
  'color-dodge': 'div ', 'color-burn': 'idiv', 'hard-light': 'hLit', 'soft-light': 'sLit', difference: 'diff', exclusion: 'smud', hue: 'hue ', saturation: 'sat ', color: 'colr', luminosity: 'lum ' };
const IDS = [-1, 0, 1, 2], PLANE = [3, 0, 1, 2];
const MAX_SIDE = 8000, MAX_PIXELS = 100_000_000;

/** A layer record: an ordinary layer, or a mark that opens or closes a folder. */
type Entry = { layer: PsdLayer } | { mark: 'open' | 'close'; name: string };

/** The words and the first style of a type layer, from its `TySh` block. */
function readType(bytes: Uint8Array): PsdText | undefined {
  if (bytes.length < 60) return;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const xx = view.getFloat64(2), xy = view.getFloat64(10), yy = view.getFloat64(26);
  // Turned, mirrored or sheared type would not look the same as a text box.
  if (!(xx > 0 && yy > 0) || Math.abs(xy) > 0.01 * xx) return;
  let all = '';
  for (let i = 0; i < bytes.length; i += 8192) all += String.fromCharCode(...bytes.subarray(i, i + 8192));
  const at = all.indexOf('Txt TEXT');
  if (at < 0) return;
  const length = view.getUint32(at + 8);
  if (length > 20000 || at + 12 + length * 2 > bytes.length) return;
  const content = Array.from({ length }, (_, i) => String.fromCharCode(view.getUint16(at + 12 + i * 2))).join('').replace(/\0+$/, '').replace(/\r\n?|\x03/g, '\n');
  if (!content.trim()) return;
  const size = Number(/\/FontSize\s+([\d.]+)/.exec(all)?.[1] ?? 12) * yy;
  const values = /\/FillColor\s*<<[^>]*?\/Values\s*\[([^\]]*)\]/.exec(all)?.[1].trim().split(/\s+/).map(Number);
  const color = values?.length === 4 ? `#${values.slice(1).map((v) => Math.round(Math.max(0, Math.min(1, v)) * 255).toString(16).padStart(2, '0')).join('')}` : '#000000';
  const just = Number(/\/Justification\s+(\d+)/.exec(all)?.[1] ?? 0);
  return { content, size: Math.round(Math.max(1, Math.min(1000, size)) * 10) / 10, color, align: just === 1 ? 'right' : just === 2 ? 'center' : just >= 3 ? 'justify' : 'left' };
}

export function writePsd(width: number, height: number, layers: PsdLayer[], merged?: Pixels): Uint8Array<ArrayBuffer> {
  // Records run from the bottom up, so a folder's closing mark comes before its layers.
  const records: Entry[] = [];
  let open: string | undefined;
  for (const l of layers) {
    if (l.group !== open) {
      if (open !== undefined) records.push({ mark: 'open', name: open });
      if (l.group !== undefined) records.push({ mark: 'close', name: '</Layer group>' });
      open = l.group;
    }
    records.push({ layer: l });
  }
  if (open !== undefined) records.push({ mark: 'open', name: open });

  const size = 40 + records.reduce((n, r) => n + 200 + ('layer' in r ? r.layer.pixels.width * r.layer.pixels.height * 5 + 16 : 16), 0) + width * height * 4 + 2;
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
  u16(records.length);
  for (const r of records) {
    const l = 'layer' in r ? r.layer : null;
    const x = l?.x ?? 0, y = l?.y ?? 0, w = l?.pixels.width ?? 0, h = l?.pixels.height ?? 0;
    i32(y); i32(x); i32(y + h); i32(x + w);
    const ids = l?.mask ? [...IDS, -2] : IDS;
    u16(ids.length);
    for (const id of ids) { i16(id); u32(2 + w * h); }
    text('8BIM'); text(KEYS[l?.blend ?? 'normal']); u8(Math.round((l?.opacity ?? 1) * 255)); u8(0); u8((l?.visible ?? true) ? 0 : 2); u8(0);
    const name = ('layer' in r ? r.layer.name : r.name).replace(/[^\x20-\x7e]/g, '?').slice(0, 63);
    const padded = Math.ceil((name.length + 1) / 4) * 4;
    u32(4 + (l?.mask ? 20 : 0) + 4 + padded + ('mark' in r ? 16 : 0));
    if (l?.mask) { u32(20); i32(y); i32(x); i32(y + h); i32(x + w); u8(0); u8(0); u16(0); } else u32(0);
    u32(0);
    const start = at; u8(name.length); text(name); at = start + padded;
    if ('mark' in r) { text('8BIM'); text('lsct'); u32(4); u32(r.mark === 'open' ? 1 : 3); }
  }
  for (const r of records) {
    const l = 'layer' in r ? r.layer : null;
    for (const c of PLANE) { u16(0); if (l) plane(l.pixels, c); }
    if (l?.mask) { u16(0); plane(l.mask, 3); }
  }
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
  /** One channel, plain or run-length packed. */
  const channel = (w: number, h: number): Uint8Array => {
    const out = new Uint8Array(w * h), compression = u16();
    if (compression === 0) for (let i = 0; i < out.length; i++) out[i] = u8();
    else if (compression === 1) {
      const rows = Array.from({ length: h }, () => u16());
      rows.forEach((length, y) => {
        const stop = at + length;
        let x = 0;
        while (at < stop) {
          const n = u8();
          if (n < 128) for (let k = 0; k <= n; k++, x++) { const v = u8(); if (x < w) out[y * w + x] = v; }
          else if (n > 128) { const v = u8(); for (let k = 0; k < 257 - n; k++, x++) if (x < w) out[y * w + x] = v; }
        }
      });
    } else throw new Error('This PSD uses a compression that cannot be read here.');
    return out;
  };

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
      const maskLength = u32(), maskEnd = at + maskLength;
      const box = maskLength >= 18 ? { top: i32(), left: i32(), bottom: i32(), right: i32(), rest: u8() } : null;
      at = maskEnd;
      const skipRanges = u32(); at += skipRanges;
      const nameStart = at, length = u8(), name = text(length);
      at = nameStart + Math.ceil((length + 1) / 4) * 4;
      // Extra blocks: the one that matters says this record opens or closes a folder.
      let section = 0;
      let type: PsdText | undefined;
      while (at + 12 <= end) {
        at += 4;
        const tag = text(4), size = u32(), next = at + size + (size % 2);
        if (tag === 'lsct' && size >= 4) section = u32();
        if (tag === 'TySh' && at + size <= bytes.length) type = readType(bytes.subarray(at, at + size));
        at = next;
      }
      at = end;
      const w = Math.max(0, right - left), h = Math.max(0, bottom - top);
      pixels += w * h;
      if (w > MAX_SIDE || h > MAX_SIDE || pixels > MAX_PIXELS) throw new Error('This PSD is too large to open here.');
      return { x: left, y: top, w, h, channels, box, section, type, name, opacity, visible: !hidden, blend: (Object.keys(KEYS) as Blend[]).find((b) => KEYS[b] === key) ?? 'normal' as Blend };
    });
    const folders: number[] = [];
    for (const r of records) {
      const data = new Uint8ClampedArray(r.w * r.h * 4);
      for (let i = 3; i < data.length; i += 4) data[i] = 255;
      let mask: Pixels | undefined;
      for (const ch of r.channels) {
        const end = at + ch.length;
        const c = ch.id === -1 ? 3 : ch.id;
        if (c >= 0 && c < 4 && r.w && r.h) channel(r.w, r.h).forEach((v, i) => { data[i * 4 + c] = v; });
        else if (ch.id === -2 && r.box && r.w && r.h) {
          const { left, top, rest } = r.box, mw = r.box.right - left, mh = r.box.bottom - top;
          if (mw > 0 && mh > 0 && mw <= MAX_SIDE && mh <= MAX_SIDE) {
            const plane = channel(mw, mh), full = new Uint8ClampedArray(r.w * r.h * 4).fill(255);
            for (let y = 0; y < r.h; y++)
              for (let x = 0; x < r.w; x++) {
                const mx = x + r.x - left, my = y + r.y - top;
                full[(y * r.w + x) * 4 + 3] = mx < 0 || my < 0 || mx >= mw || my >= mh ? rest : plane[my * mw + mx];
              }
            mask = { data: full, width: r.w, height: r.h };
          }
        }
        at = end;
      }
      // Records run from the bottom up: a closing mark starts a folder here and its opening mark ends it.
      if (r.section === 3) folders.push(layers.length);
      else if (r.section === 1 || r.section === 2) {
        for (let i = folders.pop() ?? layers.length; i < layers.length; i++) layers[i].group ??= r.name || 'Folder';
      } else if (r.w && r.h) layers.push({ name: r.name || 'Layer', x: r.x, y: r.y, opacity: r.opacity, visible: r.visible, blend: r.blend, pixels: { data, width: r.w, height: r.h }, ...(mask ? { mask } : {}), ...(r.type ? { text: r.type } : {}) });
    }
  }
  return { width, height, layers };
}
