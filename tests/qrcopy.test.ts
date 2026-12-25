import { describe, expect, it } from 'vitest';
import { createDoc, createObj } from '../src/model/factory';
import { packForQr } from '../src/export/qrCopy';
import { unpackShare } from '../src/export/share';
import { validateDoc } from '../src/model/validate';
import * as cmd from '../src/store/commands';

// Irregular numbers, so compression cannot shrink them away.
const wiggle = (seed: number) => Array.from({ length: 400 }, (_, i) => [(Math.sin(i * seed) + 1) / 2, (Math.cos(i * i * seed) + 1) / 2, 0.5]);

describe('the lighter copy carried by a QR code', () => {
  const doc = createDoc('Big board');
  for (let i = 1; i <= 6; i++)
    doc.pages[0] = cmd.addObj(doc.pages[0], createObj('path', { x: i * 10, y: 0, width: 300, height: 200, points: wiggle(i + 0.37) }));
  doc.pages[0] = cmd.addObj(doc.pages[0], createObj('image', { x: 0, y: 0, width: 10, height: 10, assetId: 'a1' }));
  doc.assets = { a1: { id: 'a1', name: 'p.png', mime: 'image/png', width: 10, height: 10 } };

  it('fits the limit by leaving pictures out and thinning strokes, and still opens', async () => {
    const copy = (await packForQr(doc, 2200))!;
    expect(copy.code.length).toBeLessThanOrEqual(2200);
    expect(copy.pictures).toBe(1);
    const back = validateDoc(JSON.parse(await unpackShare(copy.code)).doc);
    expect(Object.values(back.pages[0].objects).filter((o) => o.type === 'path')).toHaveLength(6);
    expect(Object.values(back.pages[0].objects).some((o) => o.type === 'image')).toBe(false);
  });

  it('gives up when even the thinnest copy is too big', async () => {
    expect(await packForQr(doc, 100)).toBeNull();
  });
});
