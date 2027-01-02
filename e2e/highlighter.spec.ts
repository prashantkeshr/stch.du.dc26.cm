import { expect, test } from '@playwright/test';

test('the highlighter takes colours and gradients of its own, leaving the pencil as it was', async ({ page }) => {
  await page.addInitScript(() => { localStorage.setItem('dsketch:tour', 'done'); localStorage.setItem('dsketch:ui', '{"steady":true}'); });
  await page.goto('/');
  await page.getByRole('button', { name: /Infinite canvas/ }).click();
  await page.getByLabel('Drawing canvas').waitFor();
  await page.keyboard.press('m');
  const panel = page.getByRole('toolbar', { name: 'Tool options' });
  const box = (await page.locator('.stage canvas').first().boundingBox())!;
  const x = box.x + box.width / 2 - 150, y = Math.round(box.y + box.height / 2);
  const stroke = async (at: number) => { await page.mouse.move(x, at); await page.mouse.down(); await page.mouse.move(x + 300, at, { steps: 10 }); await page.mouse.up(); };
  /** The colour on the canvas where a stroke ran, as red, green, blue. */
  const colourAt = (at: number, dx = 150) => page.locator('.stage canvas').first().evaluate((c, [px, py]) => {
    const el = c as HTMLCanvasElement, r = el.getBoundingClientRect(), k = el.width / r.width;
    return [...el.getContext('2d')!.getImageData(Math.round((px - r.left) * k), Math.round((py - r.top) * k), 1, 1).data].slice(0, 3);
  }, [x + dx, at]);

  await panel.getByRole('button', { name: 'Highlight in green' }).click();
  await stroke(y);
  await expect.poll(async () => { const [r, g, b] = await colourAt(y); return g > r + 30 && g > b; }).toBe(true);

  await panel.getByLabel('Rainbow and gradient inks').click();
  await panel.getByRole('button', { name: 'Rainbow', exact: true }).click();
  await panel.getByLabel('Rainbow and gradient inks').click();
  await stroke(y + 60);
  await expect.poll(async () => new Set((await Promise.all([20, 80, 140, 200, 260].map((dx) => colourAt(y + 60, dx)))).map((c) => c.map((v) => v >> 5).join())).size).toBeGreaterThanOrEqual(3);

  const kept = await page.evaluate(() => JSON.parse(localStorage.getItem('dsketch:pen')!));
  expect(kept.color).toBe('#1c1d21');
  expect(kept.ink).toBeUndefined();
});
