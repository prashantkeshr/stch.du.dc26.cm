// Colour suggestions from one starting colour, by moving round the colour wheel.
function toHsl(hex: string): [number, number, number] {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min, l = (max + min) / 2;
  if (!d) return [0, 0, l];
  const h = max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, d / (1 - Math.abs(2 * l - 1)), l];
}

function toHex(h: number, s: number, l: number): string {
  const f = (n: number) => {
    const k = (n + ((h % 360) + 360) / 30) % 12;
    const c = l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return Math.round(c * 255).toString(16).padStart(2, '0');
  };
  return `#${f(0)}${f(8)}${f(4)}`;
}

export function harmonies(color: string): { name: string; colors: string[] }[] {
  const base = /^#[0-9a-f]{6}$/i.test(color) ? color : '#2f4fe0';
  const [h, s, l] = toHsl(base);
  const turn = (...by: number[]) => by.map((d) => toHex(h + d, s, l));
  return [
    { name: 'Complementary', colors: turn(0, 180) },
    { name: 'Neighbouring', colors: turn(-30, 0, 30) },
    { name: 'Triadic', colors: turn(0, 120, 240) },
    { name: 'One hue', colors: [0.28, 0.45, 0.62, 0.79, 0.92].map((v) => toHex(h, s, v)) },
  ];
}
