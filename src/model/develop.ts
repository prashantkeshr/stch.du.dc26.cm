// Light, colour and detail changes worked out pixel by pixel. The result is stored as a new picture.
export interface Develop { exposure: number; shadows: number; midtones: number; highlights: number; temperature: number; tint: number; sharpen: number; soften: number; grain: number }

export const NEUTRAL: Develop = { exposure: 0, shadows: 0, midtones: 0, highlights: 0, temperature: 0, tint: 0, sharpen: 0, soften: 0, grain: 0 };

export const CONTROLS: [keyof Develop, string, number, number, number][] = [
  // key, name, min, max, step
  ['exposure', 'Exposure', -2, 2, 0.1], ['shadows', 'Curve: shadows', -100, 100, 1], ['midtones', 'Curve: midtones', -100, 100, 1],
  ['highlights', 'Curve: highlights', -100, 100, 1], ['temperature', 'Temperature', -100, 100, 1], ['tint', 'Tint', -100, 100, 1],
  ['sharpen', 'Sharpen', 0, 100, 1], ['soften', 'Noise reduction', 0, 100, 1], ['grain', 'Grain', 0, 100, 1],
];

/** A tone curve that keeps black and white fixed and bends around the quarter, half and three-quarter points. */
function curve(d: Develop): Uint8ClampedArray {
  const bump = (x: number, at: number) => Math.max(0, 1 - Math.abs(x - at) / 0.25);
  const gain = 2 ** d.exposure;
  return Uint8ClampedArray.from({ length: 256 }, (_, i) => {
    const x = Math.min(1, (i / 255) * gain);
    const bend = d.shadows * bump(x, 0.25) + d.midtones * bump(x, 0.5) + d.highlights * bump(x, 0.75);
    return Math.round((x + (bend / 100) * 0.18) * 255);
  });
}

/** Average of each pixel and its eight neighbours. */
function blurred(data: Uint8ClampedArray, w: number, h: number): Uint8ClampedArray {
  const out = new Uint8ClampedArray(data);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      for (let c = 0; c < 3; c++) {
        let sum = 0, n = 0;
        for (let dy = -1; dy <= 1; dy++)
          for (let dx = -1; dx <= 1; dx++) {
            const px = x + dx, py = y + dy;
            if (px >= 0 && py >= 0 && px < w && py < h) { sum += data[(py * w + px) * 4 + c]; n++; }
          }
        out[(y * w + x) * 4 + c] = sum / n;
      }
  return out;
}

export function develop(data: Uint8ClampedArray, w: number, h: number, d: Develop): void {
  const tone = curve(d);
  const shift = [d.temperature * 0.4, -d.tint * 0.3, -d.temperature * 0.4];
  for (let i = 0; i < data.length; i += 4)
    for (let c = 0; c < 3; c++) data[i + c] = tone[data[i + c]] + shift[c];
  if (d.soften || d.sharpen) {
    const soft = blurred(data, w, h);
    const k = d.sharpen / 100 - d.soften / 100;
    for (let i = 0; i < data.length; i += 4)
      for (let c = 0; c < 3; c++) data[i + c] = data[i + c] + (data[i + c] - soft[i + c]) * k * (k > 0 ? 1.5 : 1);
  }
  if (d.grain) {
    // Seeded, so the preview and the saved picture have the same grain.
    let seed = 7;
    for (let i = 0; i < data.length; i += 4) {
      seed = (seed * 48271) % 2147483647;
      const n = ((seed / 2147483647) - 0.5) * d.grain * 0.8;
      for (let c = 0; c < 3; c++) data[i + c] = data[i + c] + n;
    }
  }
}
