// Outlines for diagram shapes, as SVG path data: the canvas (Path2D), SVG export and library
// previews all draw from this one table.
export type LabelMode = 'centre' | 'below' | 'top' | 'compartments';
export interface ShapeDef { d: (x: number, y: number, w: number, h: number) => string; label?: LabelMode }

const n = (v: number) => +v.toFixed(2);
const P = (x: number, y: number) => `${n(x)} ${n(y)}`;
const poly = (...p: [number, number][]) => `M${p.map(([x, y]) => P(x, y)).join('L')}Z`;
const line = (x1: number, y1: number, x2: number, y2: number) => `M${P(x1, y1)}L${P(x2, y2)}`;
const rect = (x: number, y: number, w: number, h: number) => poly([x, y], [x + w, y], [x + w, y + h], [x, y + h]);
const oval = (cx: number, cy: number, rx: number, ry = rx) =>
  `M${P(cx - rx, cy)}A${n(rx)} ${n(ry)} 0 1 0 ${P(cx + rx, cy)}A${n(rx)} ${n(ry)} 0 1 0 ${P(cx - rx, cy)}Z`;

export const SHAPE_DEFS: Record<string, ShapeDef> = {
  speech: { d: (x, y, w, h) => poly([x, y], [x + w, y], [x + w, y + h * 0.75], [x + w * 0.4, y + h * 0.75], [x + w * 0.18, y + h], [x + w * 0.22, y + h * 0.75], [x, y + h * 0.75]), label: 'top' },
  thought: { d: (x, y, w, h) => oval(x + w / 2, y + h * 0.38, w / 2, h * 0.38) + oval(x + w * 0.24, y + h * 0.83, w * 0.07, h * 0.07) + oval(x + w * 0.12, y + h * 0.96, w * 0.04, h * 0.04), label: 'top' },
  callout: { d: (x, y, w, h) => rect(x, y, w, h * 0.68) + line(x + w * 0.2, y + h * 0.68, x, y + h), label: 'top' },
  heart: { d: (x, y, w, h) => { const at = (u: number, v: number) => P(x + u * w, y + v * h); return `M${at(0.5, 1)}C${at(-0.3, 0.5)} ${at(0.05, -0.2)} ${at(0.5, 0.25)}C${at(0.95, -0.2)} ${at(1.3, 0.5)} ${at(0.5, 1)}Z`; } },
  spiral: { d: (x, y, w, h) => 'M' + Array.from({ length: 145 }, (_, i) => { const a = (i / 144) * Math.PI * 6, r = i / 144 / 2; return P(x + w * (0.5 + r * Math.cos(a)), y + h * (0.5 + r * Math.sin(a))); }).join('L') },
  lightning: { d: (x, y, w, h) => poly([x + w * 0.55, y], [x + w * 0.15, y + h * 0.56], [x + w * 0.45, y + h * 0.56], [x + w * 0.35, y + h], [x + w * 0.85, y + h * 0.4], [x + w * 0.55, y + h * 0.4], [x + w * 0.8, y]) },
  ruler: { d: (x, y, w, h) => rect(x, y, w, h) + Array.from({ length: Math.min(400, Math.floor(w / 10)) }, (_, i) => line(x + i * 10, y, x + i * 10, y + h * (i % 10 ? 0.2 : 0.45))).join(''), label: 'below' },
  protractor: { d: (x, y, w, h) => `M${P(x, y + h)}A${n(w / 2)} ${n(h)} 0 0 1 ${P(x + w, y + h)}Z` + Array.from({ length: 17 }, (_, i) => { const a = ((i + 1) * Math.PI) / 18, k = i % 3 === 2 ? 0.82 : 0.91; return line(x + w / 2 - (w / 2) * Math.cos(a), y + h - h * Math.sin(a), x + w / 2 - (w / 2) * k * Math.cos(a), y + h - h * k * Math.sin(a)); }).join(''), label: 'below' },
  parallelogram: { d: (x, y, w, h) => poly([x + w * 0.18, y], [x + w, y], [x + w * 0.82, y + h], [x, y + h]) },
  cylinder: {
    d: (x, y, w, h) => {
      const r = Math.min(h * 0.16, w * 0.3), a = `${n(w / 2)} ${n(r)} 0 0`;
      return `M${P(x, y + r)}A${a} 1 ${P(x + w, y + r)}L${P(x + w, y + h - r)}A${a} 1 ${P(x, y + h - r)}Z M${P(x, y + r)}A${a} 0 ${P(x + w, y + r)}`;
    },
  },
  document: {
    d: (x, y, w, h) => `M${P(x, y)}L${P(x + w, y)}L${P(x + w, y + h * 0.85)}C${P(x + w * 0.7, y + h * 0.65)} ${P(x + w * 0.4, y + h * 1.12)} ${P(x, y + h * 0.9)}Z`,
  },
  predefined: { d: (x, y, w, h) => rect(x, y, w, h) + line(x + w * 0.1, y, x + w * 0.1, y + h) + line(x + w * 0.9, y, x + w * 0.9, y + h) },
  manual: { d: (x, y, w, h) => poly([x, y + h * 0.25], [x + w, y], [x + w, y + h], [x, y + h]) },
  cloud: {
    d: (x, y, w, h) => {
      const at = (u: number, v: number) => P(x + u * w, y + v * h);
      return `M${at(0.22, 0.85)}C${at(0, 0.85)} ${at(-0.02, 0.45)} ${at(0.2, 0.42)}C${at(0.18, 0.1)} ${at(0.52, -0.02)} ${at(0.62, 0.22)}` +
        `C${at(0.82, 0.08)} ${at(0.98, 0.3)} ${at(0.86, 0.46)}C${at(1.05, 0.55)} ${at(0.98, 0.9)} ${at(0.76, 0.85)}C${at(0.66, 1.02)} ${at(0.36, 1.02)} ${at(0.22, 0.85)}Z`;
    },
  },
  note: { d: (x, y, w, h) => { const f = Math.min(16, w / 4, h / 4); return poly([x, y], [x + w - f, y], [x + w, y + f], [x + w, y + h], [x, y + h]) + `M${P(x + w - f, y)}L${P(x + w - f, y + f)}L${P(x + w, y + f)}`; } },
  package: { d: (x, y, w, h) => { const t = Math.min(20, h * 0.25); return rect(x, y, w * 0.45, t) + rect(x, y + t, w, h - t); }, label: 'centre' },
  component: { d: (x, y, w, h) => rect(x + 8, y, w - 8, h) + rect(x, y + h * 0.22, 16, h * 0.14) + rect(x, y + h * 0.6, 16, h * 0.14) },
  actor: {
    label: 'below',
    d: (x, y, w, h) => {
      const c = x + w / 2, r = Math.min(w * 0.22, h * 0.15);
      return oval(c, y + r, r) + line(c, y + r * 2, c, y + h * 0.66) + line(x + w * 0.1, y + h * 0.42, x + w * 0.9, y + h * 0.42) +
        `M${P(x + w * 0.15, y + h)}L${P(c, y + h * 0.66)}L${P(x + w * 0.85, y + h)}`;
    },
  },
  lifeline: {
    label: 'top',
    d: (x, y, w, h) => {
      const head = Math.min(40, h);
      let d = rect(x, y, w, head);
      for (let t = y + head; t < y + h; t += 12) d += line(x + w / 2, t, x + w / 2, Math.min(t + 7, y + h));
      return d;
    },
  },
  class: { d: rect, label: 'compartments' },
  // Business process
  eventEnd: { label: 'below', d: (x, y, w, h) => oval(x + w / 2, y + h / 2, w / 2, h / 2) + oval(x + w / 2, y + h / 2, w / 2 - 3, h / 2 - 3) },
  gatewayParallel: {
    label: 'below',
    d: (x, y, w, h) => poly([x + w / 2, y], [x + w, y + h / 2], [x + w / 2, y + h], [x, y + h / 2]) + line(x + w / 2, y + h * 0.28, x + w / 2, y + h * 0.72) + line(x + w * 0.28, y + h / 2, x + w * 0.72, y + h / 2),
  },
  gatewayExclusive: {
    label: 'below',
    d: (x, y, w, h) => poly([x + w / 2, y], [x + w, y + h / 2], [x + w / 2, y + h], [x, y + h / 2]) + line(x + w * 0.36, y + h * 0.36, x + w * 0.64, y + h * 0.64) + line(x + w * 0.64, y + h * 0.36, x + w * 0.36, y + h * 0.64),
  },
  pool: { d: (x, y, w, h) => rect(x, y, w, h) + line(x + Math.min(36, w / 6), y, x + Math.min(36, w / 6), y + h) },
  // Cloud and infrastructure
  queue: { d: (x, y, w, h) => rect(x, y, w, h) + [0.6, 0.73, 0.86].map((u) => line(x + w * u, y + h * 0.15, x + w * u, y + h * 0.85)).join('') },
  bucket: {
    label: 'below',
    d: (x, y, w, h) => oval(x + w / 2, y + h * 0.12, w / 2, h * 0.12) + `M${P(x, y + h * 0.12)}L${P(x + w * 0.14, y + h)}L${P(x + w * 0.86, y + h)}L${P(x + w, y + h * 0.12)}`,
  },
  container: { d: (x, y, w, h) => rect(x, y, w, h) + Array.from({ length: 5 }, (_, i) => line(x + (w * (i + 1)) / 6, y + 6, x + (w * (i + 1)) / 6, y + h * 0.3)).join('') },
  gear: {
    label: 'below',
    d: (x, y, w, h) => {
      const cx = x + w / 2, cy = y + h / 2;
      const p = Array.from({ length: 32 }, (_, i): [number, number] => {
        const a = (i * Math.PI) / 16, r = i % 4 < 2 ? 0.5 : 0.38;
        return [cx + Math.cos(a) * w * r, cy + Math.sin(a) * h * r];
      });
      return poly(...p) + oval(cx, cy, w * 0.14, h * 0.14);
    },
  },
  // Floor plan (seen from above)
  door: { d: (x, y, w, h) => line(x, y + h, x, y) + `M${P(x, y)}A${n(w)} ${n(h)} 0 0 1 ${P(x + w, y + h)}` + line(x, y + h, x + w, y + h) },
  window: { d: (x, y, w, h) => rect(x, y, w, h) + line(x, y + h / 2, x + w, y + h / 2) },
  stairs: { d: (x, y, w, h) => rect(x, y, w, h) + Array.from({ length: 7 }, (_, i) => line(x + (w * (i + 1)) / 8, y, x + (w * (i + 1)) / 8, y + h)).join('') },
  bed: { d: (x, y, w, h) => rect(x, y, w, h) + rect(x + w * 0.1, y + h * 0.06, w * 0.34, h * 0.16) + rect(x + w * 0.56, y + h * 0.06, w * 0.34, h * 0.16) + line(x, y + h * 0.3, x + w, y + h * 0.3) },
  sofa: { d: (x, y, w, h) => rect(x, y, w, h) + rect(x + w * 0.08, y + h * 0.28, w * 0.84, h * 0.72) + line(x + w / 2, y + h * 0.28, x + w / 2, y + h) },
  chairs: { d: (x, y, w, h) => rect(x + w * 0.18, y + h * 0.18, w * 0.64, h * 0.64) + rect(x + w * 0.35, y, w * 0.3, h * 0.12) + rect(x + w * 0.35, y + h * 0.88, w * 0.3, h * 0.12) + rect(x, y + h * 0.35, w * 0.12, h * 0.3) + rect(x + w * 0.88, y + h * 0.35, w * 0.12, h * 0.3) },
  bath: { d: (x, y, w, h) => rect(x, y, w, h) + oval(x + w / 2, y + h / 2, w * 0.42, h * 0.36) },
  server: {
    label: 'below',
    d: (x, y, w, h) => [0, 1, 2].map((i) => rect(x, y + (i * h) / 3, w, h / 3 - 4) + oval(x + w - 10, y + (i * h) / 3 + h / 6 - 2, 2.5)).join(''),
  },
  router: {
    label: 'below',
    d: (x, y, w, h) => {
      const cx = x + w / 2, cy = y + h / 2, a = Math.min(w, h) * 0.28;
      const tip = (dx: number, dy: number) => `M${P(cx + dx * a - (dx - dy) * 5, cy + dy * a - (dx + dy) * 5)}L${P(cx + dx * a, cy + dy * a)}L${P(cx + dx * a - (dx + dy) * 5, cy + dy * a - (dy - dx) * 5)}`;
      return oval(cx, cy, w / 2, h / 2) + line(cx - a, cy, cx + a, cy) + line(cx, cy - a, cx, cy + a) + tip(1, 0) + tip(-1, 0) + tip(0, 1) + tip(0, -1);
    },
  },
  switch: {
    label: 'below',
    d: (x, y, w, h) => rect(x, y + h * 0.2, w, h * 0.6) + [0.12, 0.32, 0.52, 0.72].map((u) => rect(x + w * u, y + h * 0.42, w * 0.14, h * 0.18)).join(''),
  },
  firewall: {
    label: 'below',
    d: (x, y, w, h) => {
      let d = rect(x, y, w, h);
      for (let i = 1; i < 4; i++) d += line(x, y + (i * h) / 4, x + w, y + (i * h) / 4);
      for (let i = 0; i < 4; i++) for (const u of i % 2 ? [0.25, 0.75] : [0.5]) d += line(x + w * u, y + (i * h) / 4, x + w * u, y + ((i + 1) * h) / 4);
      return d;
    },
  },
  computer: { label: 'below', d: (x, y, w, h) => rect(x + w * 0.05, y, w * 0.9, h * 0.72) + line(x + w / 2, y + h * 0.72, x + w / 2, y + h * 0.9) + rect(x + w * 0.22, y + h * 0.9, w * 0.56, h * 0.1) },
  phone: { label: 'below', d: (x, y, w, h) => rect(x, y, w, h) + line(x, y + h * 0.82, x + w, y + h * 0.82) + oval(x + w / 2, y + h * 0.91, Math.min(w, h) * 0.05) },
};

export const shapePath = (name: string, x: number, y: number, w: number, h: number) => (SHAPE_DEFS[name] ?? { d: rect }).d(x, y, w, h);
