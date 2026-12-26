import { unzipSync, strFromU8 } from 'fflate';
import { describe, expect, it } from 'vitest';
import { cssFor } from '../src/export/css';
import { encodeGif } from '../src/export/gif';
import { pptxBytes } from '../src/export/pptx';
import { createDoc, createObj, textStyle } from '../src/model/factory';
import { setMode } from '../src/model/tokens';
import * as cmd from '../src/store/commands';

/** A small GIF reader, enough to check what the encoder wrote. */
function decode(gif: Uint8Array) {
  const w = gif[6] | (gif[7] << 8), palette = gif.slice(13, 13 + 768);
  let i = 13 + 768;
  const frames: number[][] = [];
  while (gif[i] !== 0x3b) {
    if (gif[i] === 0x21) { i += 2; while (gif[i]) i += gif[i] + 1; i++; continue; }
    i += 10;
    const min = gif[i++];
    const bytes: number[] = [];
    while (gif[i]) { bytes.push(...gif.slice(i + 1, i + 1 + gif[i])); i += gif[i] + 1; }
    i++;
    let bit = 0, size = min + 1, dict: number[][] = [], prev: number[] | null = null;
    const out: number[] = [], clear = 1 << min;
    const reset = () => { dict = Array.from({ length: clear + 2 }, (_, k) => [k]); size = min + 1; prev = null; };
    reset();
    for (;;) {
      let code = 0;
      for (let k = 0; k < size; k++, bit++) code |= ((bytes[bit >> 3] >> (bit & 7)) & 1) << k;
      if (code === clear) { reset(); continue; }
      if (code === clear + 1) break;
      const entry: number[] = code < dict.length ? dict[code] : [...prev!, prev![0]];
      out.push(...entry);
      if (prev && dict.length < 4096) dict.push([...(prev as number[]), entry[0]]);
      if (dict.length === 1 << size && size < 12) size++;
      prev = entry;
    }
    frames.push(out);
  }
  return { w, frames, colour: (n: number) => [palette[n * 3], palette[n * 3 + 1], palette[n * 3 + 2]] };
}

describe('animated GIF', () => {
  it('writes frames that read back with the same colours, even long noisy ones', () => {
    const w = 120, h = 100;
    let seed = 3;
    const noisy = Uint8ClampedArray.from({ length: w * h * 4 }, (_, i) => (i % 4 === 3 ? 255 : ((seed = (seed * 48271) % 2147483647) % 8) * 36));
    const red = Uint8ClampedArray.from({ length: w * h * 4 }, (_, i) => (i % 4 === 0 || i % 4 === 3 ? 255 : 0));
    const got = decode(encodeGif([red, noisy], w, h, 1000));
    expect(got.frames).toHaveLength(2);
    expect(got.frames[1]).toHaveLength(w * h);
    expect(got.colour(got.frames[0][0])[0]).toBeGreaterThan(240);
    for (const p of [0, 500, w * h - 1]) expect(Math.abs(got.colour(got.frames[1][p])[1] - noisy[p * 4 + 1])).toBeLessThan(40);
  });
});

describe('PowerPoint file', () => {
  it('holds one slide per picture, with notes', () => {
    const files = unzipSync(pptxBytes([{ png: new Uint8Array([1, 2]), width: 1920, height: 1080, notes: 'Say <hi> & wave' }, { png: new Uint8Array([3]), width: 1920, height: 1080 }]));
    expect(Object.keys(files)).toEqual(expect.arrayContaining(['[Content_Types].xml', 'ppt/presentation.xml', 'ppt/slides/slide2.xml', 'ppt/media/image2.png', 'ppt/notesSlides/notesSlide1.xml']));
    expect(files['ppt/notesSlides/notesSlide2.xml']).toBeUndefined();
    expect(strFromU8(files['ppt/notesSlides/notesSlide1.xml'])).toContain('Say &lt;hi&gt; &amp; wave');
    expect(strFromU8(files['ppt/presentation.xml']).match(/<p:sldId /g)).toHaveLength(2);
  });
});

describe('CSS inspector', () => {
  it('describes a shape as CSS', () => {
    const css = cssFor(createObj('rect', { x: 0, y: 0, width: 120, height: 40, radius: 8, fill: '#2f4fe0', stroke: { color: '#000000', width: 2, dash: 'dashed' }, shadow: true, text: textStyle({ content: 'Go', size: 14 }) }));
    for (const line of ['width: 120px;', 'height: 40px;', 'border-radius: 8px;', 'background: #2f4fe0;', 'border: 2px dashed #000000;', 'font-size: 14px;']) expect(css).toContain(line);
  });
});

describe('light and dark colour values', () => {
  it('switches every linked object to the chosen mode and back', () => {
    const doc = createDoc('m');
    const box = createObj('rect', { x: 0, y: 0, width: 1, height: 1, fill: '#ffffff', fillToken: 't' });
    doc.pages[0] = cmd.addObj(doc.pages[0], box);
    doc.tokens = [{ id: 't', name: 'Paper', color: '#ffffff', dark: '#101010' }];
    const night = setMode(doc, 'dark');
    expect(night.pages[0].objects[box.id].fill).toBe('#101010');
    expect(night.pages[0].objects[box.id].fillToken).toBe('t');
    expect(setMode(night, 'light').pages[0].objects[box.id].fill).toBe('#ffffff');
  });
});
