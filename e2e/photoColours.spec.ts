import { expect, test } from '@playwright/test';

test('colours are picked out of a picture, and a pick becomes the pen ink', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('dsketch:tour', 'done'));
  await page.goto('/');
  await page.getByRole('button', { name: /Infinite canvas/ }).click();
  await page.getByLabel('Drawing canvas').waitFor();
  const png = await page.evaluate(() => {
    const c = document.createElement('canvas');
    c.width = 60; c.height = 40;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#118844'; ctx.fillRect(0, 0, 40, 40);
    ctx.fillStyle = '#ee9900'; ctx.fillRect(40, 0, 20, 40);
    return c.toDataURL('image/png').split(',')[1];
  });
  await page.locator('input[type=file][multiple]').setInputFiles({ name: 'two.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
  await page.getByRole('button', { name: 'Colours from this picture' }).click();
  const picks = page.getByRole('group', { name: 'Picture colours' }).getByRole('button');
  await expect(picks).toHaveCount(2);
  await picks.first().click();
  expect(await page.evaluate(() => localStorage.getItem('dsketch:swatches'))).toContain('#118844');
  await page.keyboard.press('p');
  await expect(page.getByRole('toolbar', { name: 'Tool options' })).toBeVisible();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('dsketch:pen')!).color)).toBe('#118844');
});
