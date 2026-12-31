import { expect, test, type Page } from '@playwright/test';

const open = async (page: Page) => {
  await page.addInitScript(() => localStorage.setItem('dsketch:tour', 'done'));
  await page.goto('/');
  await page.getByRole('button', { name: /Infinite canvas/ }).click();
  await expect(page.getByLabel('Drawing canvas')).toBeVisible();
};
const bar = (page: Page) => page.getByRole('navigation', { name: 'Tools' });
const at = async (page: Page, name: string) => (await bar(page).getByRole('button', { name, exact: true }).boundingBox())!;
const sideBySide = async (page: Page) => (await at(page, 'Select')).y === (await at(page, 'Lasso select')).y;

for (const [width, height] of [[1920, 1080], [768, 1024], [1280, 650]] as const)
  test(`two columns at ${width} by ${height}, and one if chosen`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await open(page);
    expect(await sideBySide(page)).toBe(true);
    await page.screenshot({ path: `test-results/bar-${width}.png` });
    await page.getByRole('button', { name: 'Single column toolbar' }).click();
    expect(await sideBySide(page)).toBe(false);
    await page.reload();
    expect(await sideBySide(page)).toBe(false);
  });

test('tools can be reordered by dragging and in Customise, then reset', async ({ page }) => {
  await open(page);
  await bar(page).getByRole('button', { name: 'Pan', exact: true }).dragTo(bar(page).getByRole('button', { name: 'Select', exact: true }));
  expect((await at(page, 'Pan')).x).toBeLessThan((await at(page, 'Select')).x);
  await page.getByRole('button', { name: 'Main menu' }).click();
  await page.getByRole('menuitem', { name: 'Customise' }).click();
  await page.getByRole('button', { name: 'Move Pan down' }).click();
  await page.getByLabel('Toolbar columns').selectOption('3');
  await page.screenshot({ path: 'test-results/bar-customise.png' });
  await page.getByRole('button', { name: 'Put the toolbar back as it was' }).click();
  await page.keyboard.press('Escape');
  expect((await at(page, 'Lasso select')).x).toBeLessThan((await at(page, 'Pan')).x);
});

test('every tool is in view on a phone held sideways', async ({ page }) => {
  await page.setViewportSize({ width: 844, height: 390 });
  await open(page);
  await expect(bar(page).getByRole('button', { name: 'Layers', exact: true })).toBeInViewport({ ratio: 1 });
  await page.screenshot({ path: 'test-results/bar-sideways.png' });
});

test.describe('phone', () => {
  test.use({ viewport: { width: 360, height: 640 }, hasTouch: true, isMobile: true });
  test('the bottom bar and label follow the mode, and ink colours stay on one row', async ({ page }) => {
    await open(page);
    await page.getByRole('button', { name: 'Everything mode' }).click();
    await page.getByRole('dialog').getByLabel('Mode').selectOption('studio');
    await page.keyboard.press('Escape');
    await expect(page.getByRole('button', { name: 'Studio mode' })).toBeInViewport({ ratio: 1 });
    await expect(bar(page).getByRole('button', { name: 'Cut tool' })).toBeInViewport({ ratio: 1 });
    await expect(bar(page).getByRole('button', { name: 'Sticky note' })).toHaveCount(0);
    await bar(page).getByRole('button', { name: 'All tools' }).click();
    await page.getByRole('dialog').getByLabel('Mode').selectOption('sketch');
    await page.keyboard.press('Escape');
    const tops = await page.locator('.tool-options .swatches .swatch').evaluateAll((list) => new Set(list.map((e) => Math.round(e.getBoundingClientRect().top))).size);
    expect(tops).toBe(1);
    await page.screenshot({ path: 'test-results/bar-phone.png' });
  });
});
