import { expect, test } from '@playwright/test';

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAEklEQVR4nGP8z8Dwn4GBgQEADQ0CAfh6E4kAAAAASUVORK5CYII=', 'base64');
const errors: string[] = [];
test.beforeEach(async ({ page }) => {
  errors.length = 0;
  await page.addInitScript(() => localStorage.setItem('dsketch:tour', 'done'));
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto('/');
  await page.getByRole('button', { name: /Infinite canvas/ }).click();
  await expect(page.getByLabel('Drawing canvas')).toBeVisible();
});
test.afterEach(() => expect(errors).toEqual([]));

test('a photo grid slot takes a picture, then filters, curves and retouch brushes apply to it', async ({ page }) => {
  await page.getByRole('button', { name: 'Main menu' }).click();
  await page.getByRole('menuitem', { name: 'Insert and make' }).click();
  await page.getByLabel('What to make').selectOption('grid');
  await page.getByRole('button', { name: 'Add to board' }).click();
  await expect(page.locator('.layer')).toHaveCount(4);
  await page.locator('.layer').first().getByRole('button').first().click();
  await page.getByLabel('Choose picture').setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: PNG });
  await page.getByRole('button', { name: /Light, colour and detail/ }).click();
  await page.getByRole('button', { name: /^Emboss/ }).click();
  await expect(page.getByRole('slider', { name: 'Strength' })).toBeVisible();
  await page.getByRole('button', { name: 'Save as my filter' }).click();
  await expect(page.getByRole('button', { name: /^Mine 1/ })).toBeVisible();
  await page.getByRole('tab', { name: 'Curves' }).click();
  await page.getByRole('button', { name: 'Add a point' }).click();
  await page.getByRole('button', { name: /^Point 1/ }).press('ArrowUp');
  await expect(page.getByRole('button', { name: 'Point 1: 128 in, 130 out' })).toBeVisible();
  await page.getByRole('tab', { name: 'Colour' }).click();
  await expect(page.getByRole('slider', { name: 'Yellow to blue' })).toBeVisible();
  await page.getByRole('button', { name: 'Show original' }).click();
  await page.getByRole('button', { name: 'Apply to picture' }).click();
  await expect(page.locator('dialog[open]')).toHaveCount(0);
  await page.getByRole('button', { name: /Retouch/ }).click();
  for (const name of ['Dodge', 'Burn', 'Sponge', 'Red eye']) await expect(page.getByRole('button', { name, exact: true })).toBeVisible();
});
