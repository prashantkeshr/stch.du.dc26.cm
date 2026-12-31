import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';

const open = async (page: Page) => {
  await page.addInitScript(() => {
    localStorage.setItem('dsketch:tour', 'done');
    window.print = () => { (window as unknown as { printed: number }).printed = document.querySelectorAll('.print-root img').length; };
  });
  await page.goto('/');
  await page.getByRole('button', { name: /Infinite canvas/ }).click();
  const canvas = page.getByLabel('Drawing canvas');
  await expect(canvas).toBeVisible();
  const box = (await canvas.boundingBox())!;
  await page.keyboard.press('r');
  await page.mouse.move(box.x + box.width / 2 - 150, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 150, box.y + box.height / 2 + 100, { steps: 4 });
  await page.mouse.up();
};
const printed = (page: Page) => page.evaluate(() => (window as unknown as { printed?: number }).printed);

test('Ctrl+P prints one fitted sheet, tiles a large one and separates inks', async ({ page }) => {
  await open(page);
  await page.keyboard.press('Control+p');
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('img')).toHaveCount(1);
  await dialog.getByLabel('Print scale').selectOption('percent');
  await dialog.getByLabel('Percent of true size').fill('900');
  await expect.poll(() => dialog.getByRole('img').count()).toBeGreaterThan(1);
  await dialog.getByLabel('Crop and registration marks').check();
  await dialog.getByLabel('Name and sheet number').check();
  await page.screenshot({ path: 'test-results/print-tiled.png' });
  await dialog.getByLabel('Print scale').selectOption('fit');
  await dialog.getByLabel('Inks').selectOption('plates');
  await expect(dialog.getByRole('img')).toHaveCount(4);
  await page.screenshot({ path: 'test-results/print-plates.png' });
  await dialog.getByRole('button', { name: 'Print now' }).click();
  await expect.poll(() => printed(page)).toBe(4);
  const [file] = await Promise.all([page.waitForEvent('download'), dialog.getByRole('button', { name: 'Save as PDF' }).click()]);
  expect(readFileSync(await file.path()).subarray(0, 5).toString()).toBe('%PDF-');
});

test('only the sheets are on paper', async ({ page }) => {
  await open(page);
  await page.getByRole('navigation', { name: 'Tools' }).getByRole('button', { name: 'Print', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Print now' }).click();
  await expect.poll(() => printed(page)).toBe(1);
  await page.emulateMedia({ media: 'print' });
  await expect(page.locator('.print-root img')).toBeVisible();
  await expect(page.getByLabel('Drawing canvas')).toBeHidden();
});

for (const [width, height] of [[1366, 650], [1920, 1080]] as const)
  test(`every toolbar tool is in view at ${width} by ${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await open(page);
    const bar = page.getByRole('navigation', { name: 'Tools' });
    for (const name of ['Select', 'Insert table', 'Warp text', 'Print']) await expect(bar.getByRole('button', { name, exact: true })).toBeInViewport({ ratio: 1 });
    await page.screenshot({ path: `test-results/full-bar-${width}.png` });
  });

test.describe('phone', () => {
  test.use({ viewport: { width: 360, height: 640 }, hasTouch: true, isMobile: true });
  test('printing is under All tools and fits the screen', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('dsketch:tour', 'done'));
    await page.goto('/');
    await page.getByRole('button', { name: /Infinite canvas/ }).click();
    await page.getByRole('button', { name: 'All tools' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Print', exact: true }).click();
    await expect(page.getByLabel('Paper size')).toBeInViewport();
    await page.screenshot({ path: 'test-results/print-phone.png' });
  });
});
