// Brush tips from pictures and from Photoshop .abr files. A tip is just a grid of how much to paint.
export interface Stamp { width: number; height: number; alpha: Uint8Array }

/** Dark paints and light does not; a picture with see-through parts paints where it is solid. */
export function stampFromRgba(data: Uint8ClampedArray, width: number, height: number): Stamp {
  let clear = false;
  for (let i = 3; i < data.length; i += 4) if (data[i] < 250) { clear = true; break; }
  const alpha = new Uint8Array(width * height);
  for (let i = 0; i < alpha.length; i++) {
    const k = i * 4;
    alpha[i] = clear ? data[k + 3] : 255 - Math.round(data[k] * 0.299 + data[k + 1] * 0.587 + data[k + 2] * 0.114);
  }
  return { width, height, alpha };
}

export function shrink(s: Stamp, max: number): Stamp {
  const k = Math.min(1, max / Math.max(s.width, s.height));
  if (k === 1) return s;
  const width = Math.max(1, Math.round(s.width * k)), height = Math.max(1, Math.round(s.height * k));
  const alpha = new Uint8Array(width * height);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) alpha[y * width + x] = s.alpha[Math.min(s.height - 1, Math.floor(y / k)) * s.width + Math.min(s.width - 1, Math.floor(x / k))];
  return { width, height, alpha };
}

const MAX_SIDE = 4096, MAX_TIPS = 40;

/** The sampled tips in a .abr file (versions 1, 2 and 6 to 10). Computed round brushes are skipped. */
export function parseAbr(bytes: Uint8Array): Stamp[] {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const out: Stamp[] = [];
  let at = 0;
  const u8 = () => view.getUint8(at++);
  const u16 = () => { at += 2; return view.getUint16(at - 2); };
  const u32 = () => { at += 4; return view.getUint32(at - 4); };
  const i32 = () => { at += 4; return view.getInt32(at - 4); };

  const pixels = () => {
    const top = i32(), left = i32(), bottom = i32(), right = i32();
    const depth = u16(), packed = u8();
    const width = right - left, height = bottom - top;
    if (width < 1 || height < 1 || width > MAX_SIDE || height > MAX_SIDE || (depth !== 8 && depth !== 16)) return;
    const row = width * (depth / 8);
    const raw = new Uint8Array(row * height);
    if (!packed) { raw.set(bytes.subarray(at, at + raw.length)); at += raw.length; }
    else {
      const sizes = Array.from({ length: height }, u16);
      sizes.forEach((size, y) => {
        const end = at + size;
        let to = y * row;
        while (at < end && to < (y + 1) * row) {
          const n = view.getInt8(at++);
          if (n >= 0) for (let i = 0; i <= n; i++) raw[to++] = u8();
          else if (n > -128) { const v = u8(); for (let i = 0; i <= -n; i++) raw[to++] = v; }
        }
        at = end;
      });
    }
    out.push({ width, height, alpha: depth === 8 ? raw : raw.filter((_, i) => i % 2 === 0) });
  };

  try {
    const version = u16();
    if (version === 1 || version === 2) {
      const count = u16();
      for (let b = 0; b < count && out.length < MAX_TIPS; b++) {
        const type = u16(), size = u32(), next = at + size;
        if (type === 2) {
          at += 6;
          if (version === 2) at += u32() * 2;
          at += 9; // antialiasing and the short bounds
          pixels();
        }
        at = next;
      }
    } else if (version >= 6 && version <= 10) {
      const sub = u16();
      while (at + 12 <= bytes.length) {
        at += 4; // "8BIM"
        const key = String.fromCharCode(u8(), u8(), u8(), u8()), length = u32(), end = at + length;
        if (key === 'samp') {
          while (at + 4 <= end && out.length < MAX_TIPS) {
            const size = u32(), next = at + size + ((4 - (size % 4)) % 4);
            at += sub === 1 ? 47 : 301;
            pixels();
            at = next;
          }
        }
        at = end;
      }
    }
  } catch { /* a cut-off file keeps what was read */ }
  if (!out.length) throw new Error('No picture brushes found in that file.');
  return out;
}

export const TIP_KEY = 'dsketch:tips';
export interface Named { name: string; stamp: Stamp }
/** Picture tips the person has imported, kept on this device. */
export function savedTips(): Named[] {
  try {
    const raw = JSON.parse(localStorage.getItem(TIP_KEY) ?? '[]') as { name: string; w: number; h: number; a: string }[];
    return raw.slice(0, 12).map((t) => ({ name: String(t.name), stamp: { width: t.w, height: t.h, alpha: Uint8Array.from(atob(t.a), (c) => c.charCodeAt(0)) } }))
      .filter((t) => t.stamp.alpha.length === t.stamp.width * t.stamp.height);
  } catch { return []; }
}
