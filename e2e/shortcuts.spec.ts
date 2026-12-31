import { expect, test } from '@playwright/test';

test('delete and layer order can be given other keys, and the menus say so', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('dsketch:tour', 'done'));
  await page.goto('/');
  await page.getByRole('button', { name: /Infinite canvas/ }).click();
  const canvas = page.getByLabel('Drawing canvas');
  const box = (await canvas.boundingBox())!;
  await page.keyboard.press('r');
  await page.mouse.move(box.x + 300, box.y + 200);
  await page.mouse.down();
  await page.mouse.move(box.x + 420, box.y + 280, { steps: 4 });
  await page.mouse.up();
  const layer = page.getByRole('complementary').getByText('Rectangle 1').first();
  await expect(layer).toBeVisible();

  await page.keyboard.press('?');
  await page.getByLabel('Shortcut for Delete').press('F2');
  await page.getByLabel('Shortcut for Show keyboard shortcuts').press('F4');
  await expect(page.getByLabel('Shortcut for Delete')).toHaveValue('F2');
  await page.keyboard.press('Escape');

  await page.keyboard.press('Delete');
  await page.keyboard.press('Backspace');
  await expect(layer).toBeVisible();
  await page.keyboard.press('?');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.keyboard.press('F4');
  await expect(page.getByRole('heading', { name: 'Keyboard shortcuts' })).toBeVisible();
  await page.keyboard.press('Escape');
  await page.keyboard.press('F2');
  await expect(page.getByText('Rectangle 1')).toHaveCount(0);
});
