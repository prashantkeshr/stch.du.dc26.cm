import { expect, test, type Page } from '@playwright/test';

const open = async (page: Page) => {
  await page.addInitScript(() => localStorage.setItem('dsketch:tour', 'done'));
  await page.goto('/');
  await page.getByRole('button', { name: /Infinite canvas/ }).click();
  await expect(page.getByLabel('Drawing canvas')).toBeVisible();
};
const opacity = (page: Page) => page.getByRole('navigation', { name: 'Tools' }).evaluate((e) => Number(getComputedStyle(e).opacity));

test('tools fade while a line is drawn and come back, unless asked to stay', async ({ page }) => {
  await open(page);
  const box = (await page.getByLabel('Drawing canvas').boundingBox())!;
  const x = box.x + box.width / 2, y = box.y + box.height / 2;
  const drag = async () => { await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + 120, y + 40, { steps: 6 }); };
  await page.keyboard.press('p');
  await drag();
  await expect.poll(() => opacity(page)).toBeLessThan(0.5);
  await page.mouse.up();
  await expect.poll(() => opacity(page)).toBe(1);
  await page.getByRole('button', { name: 'Main menu' }).click();
  await page.getByRole('menuitem', { name: 'Customise' }).click();
  await page.getByLabel('Keep panels showing while I draw').check();
  await page.keyboard.press('Escape');
  await drag();
  await page.waitForTimeout(400);
  expect(await opacity(page)).toBe(1);
  await page.mouse.up();
});

test('a picture takes vibrance, a colour file, locked painting and a faded folder', async ({ page }) => {
  await open(page);
  const png = await page.evaluate(() => {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const x = c.getContext('2d')!;
    x.fillStyle = '#8a7a70';
    x.fillRect(8, 8, 48, 48);
    return c.toDataURL().split(',')[1];
  });
  await page.locator('input[type=file][multiple]').first().setInputFiles({ name: 'box.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });

  await page.getByRole('button', { name: 'Light, colour and detail' }).click();
  await page.getByRole('tab', { name: 'Light and detail' }).click();
  await page.getByLabel('Vibrance', { exact: true }).fill('60');
  await page.getByLabel('Clarity', { exact: true }).fill('30');
  await page.getByRole('tab', { name: 'Colour' }).click();
  const rows = [0, 1].flatMap((b) => [0, 1].flatMap((g) => [0, 1].map((r) => `${b} ${g} ${r}`)));
  await page.getByLabel('Load a .cube colour file').setInputFiles({ name: 'swap.cube', mimeType: 'text/plain', buffer: Buffer.from(['LUT_3D_SIZE 2', ...rows].join('\n')) });
  await expect(page.getByRole('button', { name: 'Remove swap' })).toBeVisible();
  await page.getByRole('button', { name: 'Apply to picture' }).click();
  await page.getByRole('button', { name: 'Light, colour and detail' }).click();
  await page.getByRole('tab', { name: 'Colour' }).click();
  await expect(page.getByRole('button', { name: 'Remove swap' })).toBeVisible();
  await page.keyboard.press('Escape');

  await page.getByRole('button', { name: 'Retouch and select' }).click();
  await page.getByLabel('Lock transparent pixels').check();
  const picture = page.getByLabel('Picture', { exact: true });
  const box = (await picture.boundingBox())!;
  await page.mouse.move(box.x + 2, box.y + 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 8 });
  await page.mouse.up();
  const pixel = (x: number, y: number) => picture.evaluate((c, at) => [...(c as HTMLCanvasElement).getContext('2d')!.getImageData(at[0], at[1], 1, 1).data], [x, y]);
  expect((await pixel(3, 3))[3]).toBe(0);
  expect((await pixel(31, 31))[0]).toBeGreaterThan(180);

  await page.getByLabel('Folder name').fill('art');
  await page.getByLabel('Folder name').press('Enter');
  await page.getByLabel('Folder opacity').fill('50');
  expect((await pixel(31, 31))[3]).toBeGreaterThan(100);
  expect((await pixel(31, 31))[3]).toBeLessThan(150);
  await page.screenshot({ path: 'test-results/retouch-folder.png' });
});
