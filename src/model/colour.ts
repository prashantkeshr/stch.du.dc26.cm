// Hex colours with optional opacity, and the hue, saturation and lightness behind them.
export interface Hsla { h: number; s: number; l: number; a: number }

const HEX = /^#?([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i;

/** "#RGB", "#RRGGBB" or "#RRGGBBAA", with or without the hash, as a full lower-case hex colour; null if it is not one. */
export function parseHex(text: string): string | null {
  const m = HEX.exec(text.trim());
  if (!m) return null;
  const v = m[1].length === 3 ? [...m[1]].map((c) => c + c).join('') : m[1];
  return `#${v.toLowerCase()}`;
}

export function hexToHsla(hex: string): Hsla {
  const v = parseHex(hex) ?? '#000000';
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(v.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b), min = Math.min(r, g, b), c = max - min, l = (max + min) / 2;
  const h = !c ? 0 : max === r ? ((g - b) / c + 6) % 6 : max === g ? (b - r) / c + 2 : (r - g) / c + 4;
  // Not rounded, so a colour survives the trip there and back.
  return { h: h * 60, s: c ? (c / (1 - Math.abs(2 * l - 1))) * 100 : 0, l: l * 100, a: v.length === 9 ? (parseInt(v.slice(7), 16) / 255) * 100 : 100 };
}

export function hslaToHex({ h, s, l, a }: Hsla): string {
  const k = (s / 100) * Math.min(l / 100, 1 - l / 100);
  const part = (n: number) => { const x = (n + h / 30) % 12; return Math.round(255 * (l / 100 - k * Math.max(-1, Math.min(x - 3, 9 - x, 1)))).toString(16).padStart(2, '0'); };
  return `#${part(0)}${part(8)}${part(4)}${a < 100 ? Math.round(a * 2.55).toString(16).padStart(2, '0') : ''}`;
}
