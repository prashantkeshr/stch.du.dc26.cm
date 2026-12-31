import { expect, test } from '@playwright/test';

test('adjusting a picture and filling a gap run in a background worker', async ({ page }) => {
  const workers: string[] = [];
  page.on('worker', (w) => workers.push(w.url()));
  await page.addInitScript(() => localStorage.setItem('dsketch:tour', 'done'));
  await page.goto('/');
  await page.getByRole('button', { name: /Infinite canvas/ }).click();
  await expect(page.getByLabel('Drawing canvas')).toBeVisible();
  const png = await page.evaluate(() => {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const x = c.getContext('2d')!;
    x.fillStyle = '#808080';
    x.fillRect(0, 0, 64, 64);
    return c.toDataURL().split(',')[1];
  });
  await page.locator('input[type=file][multiple]').first().setInputFiles({ name: 'grey.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
  await page.getByRole('button', { name: 'Light, colour and detail' }).click();
  await page.getByRole('tab', { name: 'Light and detail' }).click();
  await page.getByLabel('Exposure', { exact: true }).fill('1');
  const shown = () => page.getByRole('img', { name: 'Preview' }).evaluate((c) => (c as HTMLCanvasElement).getContext('2d')!.getImageData(5, 5, 1, 1).data[0]);
  await expect.poll(shown).toBeGreaterThan(200);
  expect(workers.length).toBe(1);
  await page.getByRole('button', { name: 'Apply to picture' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);

  await page.getByRole('button', { name: 'Retouch and select' }).click();
  await page.getByRole('button', { name: 'Select box' }).click();
  const box = (await page.getByLabel('Picture', { exact: true }).boundingBox())!;
  await page.mouse.move(box.x + box.width * 0.3, box.y + box.height * 0.3);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.6, box.y + box.height * 0.6, { steps: 4 });
  await page.mouse.up();
  await page.getByRole('button', { name: 'Remove and fill in' }).click();
  await expect(page.getByRole('button', { name: 'Remove and fill in' })).toHaveCount(0);
});
