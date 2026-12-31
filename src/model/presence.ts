// Vibrance (colour, mostly where it is weak) and clarity (contrast between neighbouring areas).

export function vibrance(data: Uint8ClampedArray, amount: number): void {
  for (let i = 0; i < data.length; i += 4) {
    const max = Math.max(data[i], data[i + 1], data[i + 2]), min = Math.min(data[i], data[i + 1], data[i + 2]);
    const dull = 1 - (max ? (max - min) / max : 0);
    const k = 1 + (amount / 100) * dull * dull * 1.6;
    const grey = data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114;
    for (let c = 0; c < 3; c++) data[i + c] = grey + (data[i + c] - grey) * k;
  }
}

export function clarity(data: Uint8ClampedArray, w: number, h: number, amount: number): void {
  // The reach grows with the picture, so the preview matches the saved result.
  const r = Math.max(2, Math.round(Math.max(w, h) / 50));
  const light = new Float32Array(w * h);
  for (let i = 0; i < light.length; i++) light[i] = data[i * 4] * 0.299 + data[i * 4 + 1] * 0.587 + data[i * 4 + 2] * 0.114;
  // A box average along the rows, then down the columns, edges repeated.
  const pass = (from: Float32Array, length: number, lines: number, step: number, jump: number) => {
    const to = new Float32Array(from.length);
    for (let line = 0; line < lines; line++) {
      const get = (i: number) => from[line * jump + Math.max(0, Math.min(length - 1, i)) * step];
      let sum = 0;
      for (let i = -r; i <= r; i++) sum += get(i);
      for (let i = 0; i < length; i++) {
        to[line * jump + i * step] = sum / (2 * r + 1);
        sum += get(i + r + 1) - get(i - r);
      }
    }
    return to;
  };
  const soft = pass(pass(light, w, h, 1, w), h, w, w, 1);
  for (let i = 0; i < light.length; i++) {
    const more = (light[i] - soft[i]) * (amount / 100) * 0.8;
    for (let c = 0; c < 3; c++) data[i * 4 + c] += more;
  }
}
