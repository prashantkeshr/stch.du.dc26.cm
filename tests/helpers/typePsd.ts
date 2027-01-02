/** A smallest possible PSD with one type layer, laid out as Photoshop's file format describes it. */
export function typeLayerPsd(o: { words: string; size: number; scale?: number; turn?: number; rgb?: [number, number, number]; justification?: number }): Uint8Array {
  const u8 = (v: number) => [v & 255];
  const u16 = (v: number) => [(v >> 8) & 255, v & 255];
  const u32 = (v: number) => [(v >>> 24) & 255, (v >> 16) & 255, (v >> 8) & 255, v & 255];
  const ascii = (s: string) => [...s].map((c) => c.charCodeAt(0));
  const f64 = (v: number) => { const b = new DataView(new ArrayBuffer(8)); b.setFloat64(0, v); return [...new Uint8Array(b.buffer)]; };
  const [r, g, b] = o.rgb ?? [0, 0, 0], k = o.scale ?? 1, turn = o.turn ?? 0;
  const engine = ascii(`<< /EngineDict << /ParagraphRun << /Justification ${o.justification ?? 0} >> /StyleRun << /FontSize ${o.size}.0 /FillColor << /Type 1 /Values [ 1.0 ${r}.0 ${g}.0 ${b}.0 ] >> >> >> >>`);
  const unicode = [...u32(o.words.length + 1), ...[...o.words, '\0'].flatMap((c) => u16(c.charCodeAt(0)))];
  const tysh = [
    ...u16(1), ...[k * Math.cos(turn), k * Math.sin(turn), -k * Math.sin(turn), k * Math.cos(turn), 10, 40].flatMap(f64), ...u16(50), ...u32(16),
    ...u32(1), ...u16(0), ...u32(0), ...ascii('TxLr'), ...u32(2),
    ...u32(0), ...ascii('Txt '), ...ascii('TEXT'), ...unicode,
    ...u32(10), ...ascii('EngineData'), ...ascii('tdta'), ...u32(engine.length), ...engine,
  ];
  if (tysh.length % 2) tysh.push(0);
  const name = [4, ...ascii('Type'), 0, 0, 0];
  const extra = [...u32(0), ...u32(0), ...name, ...ascii('8BIM'), ...ascii('TySh'), ...u32(tysh.length), ...tysh];
  const record = [...u32(10), ...u32(20), ...u32(40), ...u32(80), ...u16(0), ...ascii('8BIM'), ...ascii('norm'), ...u8(255), 0, 0, 0, ...u32(extra.length), ...extra];
  const info = [...u16(1), ...record];
  const section = [...u32(info.length), ...info];
  return Uint8Array.from([...ascii('8BPS'), ...u16(1), 0, 0, 0, 0, 0, 0, ...u16(4), ...u32(100), ...u32(100), ...u16(8), ...u16(3), ...u32(0), ...u32(0), ...u32(section.length), ...section]);
}
