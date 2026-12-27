import { expect, test } from '@playwright/test';

test('saved work comes first on the start page; a newcomer sees Start something first', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('dsketch:tour', 'done'));
  await page.goto('/');
  const headings = page.locator('.dashboard h2');
  await expect(headings).toHaveText(['Start something', 'Templates', 'Your projects']);
  await page.getByRole('button', { name: /Infinite canvas/ }).click();
  await expect(page.getByLabel('Drawing canvas')).toBeVisible();
  await page.goto('/');
  await expect(headings).toHaveText(['Your projects', 'Start something', 'Templates']);
});
