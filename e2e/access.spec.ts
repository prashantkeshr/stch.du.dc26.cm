import { expect, test, type Page } from '@playwright/test';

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

async function drag(page: Page, a: [number, number], b: [number, number]) {
  const box = (await page.getByLabel('Drawing canvas').boundingBox())!;
  await page.mouse.move(box.x + a[0], box.y + a[1]);
  await page.mouse.down();
  await page.mouse.move(box.x + b[0], box.y + b[1], { steps: 6 });
  await page.mouse.up();
}
const field = (page: Page, name: string) => page.getByRole('textbox', { name, exact: true });
const said = (page: Page) => page.locator('.announcer');

test('objects can be reached, moved, resized, turned and typed in from the keyboard', async ({ page }) => {
  await page.keyboard.press('r');
  await drag(page, [100, 100], [200, 160]);
  await page.keyboard.press('o');
  await drag(page, [300, 100], [360, 160]);
  await page.getByLabel('Drawing canvas').focus();
  await page.keyboard.press('Escape');
  await expect(said(page)).toHaveText('Nothing selected.');
  await page.keyboard.press('Tab');
  await expect(said(page)).toContainText('rect, 1 of 2');
  await page.keyboard.press('Tab');
  await expect(said(page)).toContainText('ellipse, 2 of 2');
  await page.keyboard.press(',');
  await expect(said(page)).toContainText('1 of 2');
  await page.keyboard.press('Alt+Shift+ArrowRight');
  await expect(field(page, 'W')).toHaveValue('110');
  await page.keyboard.press('Alt+Shift+Period');
  await expect(said(page)).toContainText('turned 15 degrees');
  await page.keyboard.press('Enter');
  await page.keyboard.type('Hi');
  await page.keyboard.press('Escape');
  await expect(said(page)).toContainText('Says: Hi');
});

test('closing a menu gives focus back, and contrast and size settings stick', async ({ page }) => {
  const menu = page.getByRole('button', { name: 'Main menu' });
  await menu.click();
  await page.keyboard.press('Escape');
  await expect(menu).toBeFocused();
  await menu.click();
  await page.getByRole('menuitem', { name: 'Customise' }).click();
  await page.getByLabel('High contrast').check();
  await page.getByLabel('Words and buttons size').selectOption('larger');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-contrast', 'high');
  await expect(page.locator('html')).toHaveAttribute('data-size', 'larger');
  expect((await menu.boundingBox())!.width).toBeGreaterThanOrEqual(44);
});

test('the largest size on a small laptop keeps every tool and Export on screen', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 700 });
  await page.evaluate(() => localStorage.setItem('dsketch:ui', JSON.stringify({ size: 'larger' })));
  await page.reload();
  const bar = page.getByRole('navigation', { name: 'Tools' });
  await expect(bar).toBeVisible();
  expect(await bar.evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(true);
  await expect(page.getByRole('button', { name: 'Export' })).toBeInViewport({ ratio: 1 });
});
