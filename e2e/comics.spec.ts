import { expect, test } from '@playwright/test';

test('comic panels, speed lines, tone, a mock-up and a lesson go onto the board', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('dsketch:tour', 'done'));
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await page.getByRole('button', { name: /Infinite canvas/ }).click();
  await expect(page.locator('.canvas-host')).toBeVisible();
  const make = async (what: string) => {
    await page.keyboard.press('Control+k');
    await page.getByRole('combobox', { name: /command|search/i }).fill('Insert and make');
    await page.keyboard.press('Enter');
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('combobox', { name: 'What to make' }).selectOption(what);
    await dialog.getByRole('button', { name: 'Add to board' }).click();
    await expect(dialog).toBeHidden();
  };
  for (const what of ['comic', 'speed', 'tone', 'product', 'lesson']) await make(what);
  await page.keyboard.press('Shift+Digit1');
  await page.screenshot({ path: 'test-results/comics.png' });
  expect(errors).toEqual([]);
});
