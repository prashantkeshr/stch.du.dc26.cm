// Perspective correction: the four chosen corners of a photo become the corners of a flat rectangle.
export type Quad = [number, number][];

/** Solves for the projective map taking the output rectangle's corners to the quad's. */
function homography(w: number, h: number, quad: Quad): number[] {
  const from = [[0, 0], [w - 1, 0], [w - 1, h - 1], [0, h - 1]];
  const rows: number[][] = [];
  from.forEach(([x, y], i) => {
    const [u, v] = quad[i];
    rows.push([x, y, 1, 0, 0, 0, -x * u, -y * u, u], [0, 0, 0, x, y, 1, -x * v, -y * v, v]);
  });
  for (let c = 0; c < 8; c++) {
    let p = c;
    for (let r = c + 1; r < 8; r++) if (Math.abs(rows[r][c]) > Math.abs(rows[p][c])) p = r;
    [rows[c], rows[p]] = [rows[p], rows[c]];
    const d = rows[c][c] || 1e-12;
    rows[c] = rows[c].map((v) => v / d);
    for (let r = 0; r < 8; r++) if (r !== c) { const k = rows[r][c]; rows[r] = rows[r].map((v, i) => v - k * rows[c][i]); }
  }
  return rows.map((r) => r[8]);
}

export function warp(src: Uint8ClampedArray, sw: number, sh: number, quad: Quad, w: number, h: number): Uint8ClampedArray {
  const [a, b, c, d, e, f, g, k] = homography(w, h, quad);
  const out = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const z = g * x + k * y + 1;
      const u = Math.min(sw - 1, Math.max(0, (a * x + b * y + c) / z)), v = Math.min(sh - 1, Math.max(0, (d * x + e * y + f) / z));
      const x0 = Math.floor(u + 1e-6), y0 = Math.floor(v + 1e-6), fx = Math.max(0, u - x0), fy = Math.max(0, v - y0);
      const x1 = Math.min(sw - 1, x0 + 1), y1 = Math.min(sh - 1, y0 + 1);
      for (let n = 0; n < 4; n++) {
        const top = src[(y0 * sw + x0) * 4 + n] * (1 - fx) + src[(y0 * sw + x1) * 4 + n] * fx;
        const low = src[(y1 * sw + x0) * 4 + n] * (1 - fx) + src[(y1 * sw + x1) * 4 + n] * fx;
        out[(y * w + x) * 4 + n] = top * (1 - fy) + low * fy;
      }
    }
  return out;
}
