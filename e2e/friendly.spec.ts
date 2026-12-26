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

test('search layers, undo a delete from the message, pick a hex colour, read help', async ({ page }) => {
  await page.keyboard.press('r');
  await expect(page.getByRole('note')).toContainText('Drag to draw');
  await drag(page, [100, 100], [200, 160]);
  await page.keyboard.press('o');
  await drag(page, [300, 100], [360, 160]);
  await page.getByLabel('Search layers').fill('ellipse');
  await expect(page.locator('.layer')).toHaveCount(1);
  await page.getByLabel('Search layers').fill('zzz');
  await expect(page.getByText('No layer matches.')).toBeVisible();
  await page.getByLabel('Search layers').fill('');
  await page.getByRole('button', { name: 'Fill: more colours' }).click();
  await page.getByLabel('Fill hex').fill('#123456');
  await page.getByRole('button', { name: 'Use colour' }).click();
  await page.getByRole('button', { name: 'Save swatch' }).click();
  await expect(page.getByRole('button', { name: 'Fill saved #123456' })).toBeVisible();
  await page.getByLabel('Drawing canvas').focus();
  await page.keyboard.press('Delete');
  await expect(page.locator('.layer')).toHaveCount(1);
  await page.locator('.toast').getByRole('button', { name: 'Undo' }).click();
  await expect(page.locator('.layer')).toHaveCount(2);
  await page.getByRole('button', { name: 'Main menu' }).click();
  await page.getByRole('menuitem', { name: 'Help' }).click();
  await page.getByLabel('Search help').fill('export');
  await expect(page.getByText('Press Ctrl+E')).toBeVisible();
});

test('a phone gets a bar that fits, without sideways scrolling', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const bar = page.getByRole('navigation', { name: 'Tools' });
  expect(await bar.evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(true);
  await expect(bar.getByRole('button', { name: 'Pencil' })).toBeVisible();
  await expect(bar.getByRole('button', { name: 'Star' })).toBeHidden();
  const offscreen = await page.evaluate(() => [...document.querySelectorAll('header button, nav button')].filter((e) => e.getBoundingClientRect().right > innerWidth + 1).length);
  expect(offscreen).toBe(0);
  await page.getByRole('button', { name: 'All tools' }).click();
  await expect(page.getByRole('button', { name: 'Star' })).toBeVisible();
});
