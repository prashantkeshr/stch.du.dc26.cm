import { expect, test } from '@playwright/test';

test('Hindi reaches dialogs and side panels, and choices still work', async ({ page }) => {
  await page.addInitScript(() => { localStorage.setItem('dsketch:tour', 'done'); localStorage.setItem('dsketch:lang', 'hi'); });
  await page.goto('/');
  await page.getByRole('button', { name: /Infinite canvas/ }).click();
  const canvas = page.getByLabel('Drawing canvas').or(page.locator('.stage canvas').first()).first();
  await expect(canvas).toBeVisible();
  // the page settings show with the select tool; a blank board starts with the pen
  await page.keyboard.press('v');
  await expect(page.getByText('कागज़', { exact: true }).first()).toBeVisible();
  await expect(page.getByText('जाली', { exact: true })).toBeVisible();
  await page.screenshot({ path: 'test-results/hindi-panel.png' });
  await page.keyboard.press('Control+p');
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByText('छपाई का पैमाना').or(dialog.getByText('आकार', { exact: true })).first()).toBeVisible();
  await dialog.locator('select').nth(3).selectOption('percent');
  await expect(dialog.getByText('प्रतिशत', { exact: true })).toBeVisible();
  await page.screenshot({ path: 'test-results/hindi-print.png' });
});
