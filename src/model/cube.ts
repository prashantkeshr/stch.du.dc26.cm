// Colour look-up tables from .cube files, kept small enough to store with the picture.
export interface Lut { name: string; size: number; /** size³ red, green, blue bytes, red changing fastest */ table: string }

const MAX = 33;
const toText = (bytes: Uint8Array) => { let s = ''; for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode(...bytes.subarray(i, i + 8192)); return btoa(s); };
const fromText = (text: string) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

export function parseCube(source: string, name: string): Lut {
  const bad = () => new Error('That is not a 3D .cube colour file this app can read.');
  let size = 0;
  const values: number[] = [];
  for (const line of source.split(/\r?\n/)) {
    const words = line.trim().split(/\s+/);
    if (words[0] === 'LUT_3D_SIZE') size = Number(words[1]);
    else if (words.length === 3 && words.every((w) => Number.isFinite(Number(w)))) values.push(...words.map(Number));
    if (size > 129 || values.length > 129 ** 3 * 3) throw bad();
  }
  if (!Number.isInteger(size) || size < 2 || values.length !== size ** 3 * 3) throw bad();
  // A large table is thinned to 33 points a side.
  const out = Math.min(size, MAX), table = new Uint8Array(out ** 3 * 3);
  const pick = (i: number) => Math.round((i * (size - 1)) / (out - 1));
  for (let b = 0; b < out; b++)
    for (let g = 0; g < out; g++)
      for (let r = 0; r < out; r++) {
        const from = ((pick(b) * size + pick(g)) * size + pick(r)) * 3, to = ((b * out + g) * out + r) * 3;
        for (let c = 0; c < 3; c++) table[to + c] = Math.round(Math.max(0, Math.min(1, values[from + c])) * 255);
      }
  return { name: name.slice(0, 40), size: out, table: toText(table) };
}

/** A table read back from storage: only if its length matches its size. */
export function cleanLut(raw: unknown): Lut | undefined {
  const r = raw as Partial<Lut> | undefined;
  if (!r || !Number.isInteger(r.size) || r.size! < 2 || r.size! > MAX || typeof r.table !== 'string' || r.table.length !== Math.ceil((r.size! ** 3 * 3) / 3) * 4) return undefined;
  return { name: String(r.name ?? 'Look').slice(0, 40), size: r.size!, table: r.table };
}

export function applyLut(data: Uint8ClampedArray, lut: Lut, amount: number): void {
  const table = fromText(lut.table), n = lut.size, k = amount / 100;
  const step = [3, n * 3, n * n * 3];
  for (let i = 0; i < data.length; i += 4) {
    const at = [0, 1, 2].map((c) => (data[i + c] / 255) * (n - 1));
    const low = at.map((v) => Math.min(n - 2, Math.floor(v))), part = at.map((v, c) => v - low[c]);
    const base = low[0] * step[0] + low[1] * step[1] + low[2] * step[2];
    for (let c = 0; c < 3; c++) {
      let v = 0;
      // Weighted by how near each of the eight surrounding points is.
      for (let corner = 0; corner < 8; corner++) {
        let weight = 1, offset = base + c;
        for (let axis = 0; axis < 3; axis++) {
          const up = (corner >> axis) & 1;
          weight *= up ? part[axis] : 1 - part[axis];
          offset += up * step[axis];
        }
        if (weight) v += table[offset] * weight;
      }
      data[i + c] = data[i + c] + (v - data[i + c]) * k;
    }
  }
}
