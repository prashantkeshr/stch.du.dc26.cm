
/** The colour at a place on a wheel of radius 1: hue round it, strength outward, `value` for brightness. */
export function wheelColor(x: number, y: number, value: number): string {
  const sat = Math.min(1, Math.hypot(x, y)), hue = ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
  const f = (n: number) => {
    const k = (n + hue / 60) % 6;
    return Math.round(255 * value * (1 - sat * Math.max(0, Math.min(k, 4 - k, 1)))).toString(16).padStart(2, '0');
  };
  return `#${f(5)}${f(3)}${f(1)}`;
}
