import { expect, test } from '@playwright/test';

test('a gradient ink paints in changing colours on a paint layer', async ({ page }) => {
  await page.addInitScript(() => { localStorage.setItem('dsketch:tour', 'done'); localStorage.setItem('dsketch:ui', '{"steady":true}'); });
  await page.goto('/');
  await page.getByRole('button', { name: /Infinite canvas/ }).click();
  await page.getByLabel('Drawing canvas').waitFor();
  await page.keyboard.press('i');
  const panel = page.getByRole('toolbar', { name: 'Tool options' });
  await panel.getByLabel('Rainbow and gradient inks').click();
  await panel.getByRole('button', { name: 'Rainbow', exact: true }).click();
  await panel.getByLabel('Rainbow and gradient inks').click();
  const box = (await page.locator('.stage canvas').first().boundingBox())!;
  const x = box.x + box.width / 2 - 150, y = Math.round(box.y + box.height / 2);
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 300, y, { steps: 20 });
  await page.mouse.up();
  await expect.poll(() => page.locator('.stage canvas').first().evaluate((c, [px, py]) => {
    const el = c as HTMLCanvasElement, r = el.getBoundingClientRect(), k = el.width / r.width;
    const ctx = el.getContext('2d')!;
    return new Set([20, 80, 140, 200, 260].map((dx) => [...ctx.getImageData(Math.round((px + dx - r.left) * k), Math.round((py - r.top) * k), 1, 1).data].slice(0, 3).map((v) => v >> 5).join())).size;
  }, [x, y])).toBeGreaterThanOrEqual(3);
});
