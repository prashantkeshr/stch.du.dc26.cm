import { expect, test, type Page } from '@playwright/test';

const open = async (page: Page, returning: boolean) => {
  if (returning) await page.addInitScript(() => localStorage.setItem('dsketch:tour', 'done'));
  await page.goto('/');
  await page.getByRole('button', { name: /Infinite canvas/ }).click();
  await expect(page.getByLabel('Drawing canvas')).toBeVisible();
};
const rail = (page: Page, name: string) => page.getByRole('navigation', { name: 'Tools' }).getByRole('button', { name, exact: true });

test('newcomers start on the whiteboard; each mode shows its own tools and menu', async ({ page }) => {
  await open(page, false);
  await expect(page.locator('.mode-pick')).toHaveValue('board');
  await expect(rail(page, 'Sticky note')).toBeVisible();
  await expect(rail(page, 'Cut tool')).toHaveCount(0);
  await page.screenshot({ path: 'test-results/mode-board.png' });

  await page.locator('.mode-pick').selectOption('sketch');
  await expect(rail(page, 'Sticky note')).toHaveCount(0);
  await expect(rail(page, 'Pencil')).toHaveAttribute('aria-pressed', 'true');
  await page.screenshot({ path: 'test-results/mode-sketch.png' });

  await page.locator('.mode-pick').selectOption('studio');
  await expect(rail(page, 'Cut tool')).toBeVisible();
  await page.getByRole('button', { name: 'Main menu' }).click();
  await expect(page.getByRole('menuitem', { name: 'Warp text' })).toBeVisible();
  await expect(page.getByRole('menuitem', { name: 'Timer and voting' })).toHaveCount(0);
  await page.screenshot({ path: 'test-results/mode-studio.png' });
  await page.getByRole('menuitem', { name: 'Show everything' }).click();
  await expect(rail(page, 'Sticky note')).toBeVisible();
  await page.reload();
  await expect(page.locator('.mode-pick')).toHaveValue('all');
});

test('people who already use the app keep every tool', async ({ page }) => {
  await open(page, true);
  await expect(page.locator('.mode-pick')).toHaveValue('all');
  await expect(rail(page, 'Cut tool')).toBeVisible();
});

test('a wide screen has a button for each mode', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 900 });
  await open(page, true);
  const group = page.getByRole('group', { name: 'Mode' });
  await group.getByRole('button', { name: 'Studio' }).click();
  await expect(group.getByRole('button', { name: 'Studio' })).toHaveAttribute('aria-pressed', 'true');
  await page.screenshot({ path: 'test-results/mode-wide.png' });
});

test.describe('phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  test('mode is chosen under All tools', async ({ page }) => {
    await open(page, true);
    await page.getByRole('button', { name: 'All tools' }).click();
    await page.getByRole('dialog').getByLabel('Mode').selectOption('sketch');
    await expect(page.getByRole('dialog').getByRole('button', { name: 'Sticky note' })).toHaveCount(0);
    await page.screenshot({ path: 'test-results/mode-phone.png' });
  });
});
