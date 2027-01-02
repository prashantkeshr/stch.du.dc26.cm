import { expect, test } from '@playwright/test';
import { typeLayerPsd } from '../tests/helpers/typePsd';

test('a PSD type layer arrives as text that can be edited', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('dsketch:tour', 'done'));
  await page.goto('/');
  await page.getByRole('button', { name: /Infinite canvas/ }).click();
  await page.getByLabel('Drawing canvas').waitFor();
  await page.getByLabel('PSD file').setInputFiles({ name: 'card.psd', mimeType: 'image/vnd.adobe.photoshop', buffer: Buffer.from(typeLayerPsd({ words: 'Grand opening', size: 30 })) });
  await page.locator('.layer', { hasText: 'Grand opening' }).click();
  await expect(page.getByLabel('Wrap words around things on top')).toBeVisible();
});
