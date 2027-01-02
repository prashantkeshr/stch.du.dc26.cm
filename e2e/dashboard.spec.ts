import { expect, test, type Page } from '@playwright/test';

const make = async (page: Page, times: number) => {
  for (let i = 0; i < times; i++) {
    await page.goto('/#/');
    await page.getByRole('button', { name: /Infinite canvas/ }).click();
    await expect(page.getByLabel('Drawing canvas')).toBeVisible();
  }
  await page.goto('/#/');
};
const recent = (page: Page) => page.getByRole('region', { name: 'Recent' }).locator('li');
const work = (page: Page) => page.getByRole('region', { name: 'My work' }).locator('li');

test('saved work comes first on the start page; a newcomer sees Start something first', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('dsketch:tour', 'done'));
  await page.goto('/');
  const headings = page.locator('.dashboard h2');
  await expect(headings).toHaveText(['Start something', 'Templates', 'My work']);
  await make(page, 1);
  await expect(headings).toHaveText(['Recent', 'Start something', 'Templates', 'My work']);
});

test('six recent projects, then all of them under My work, eight at a time', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('dsketch:tour', 'done'));
  await page.goto('/');
  await make(page, 10);
  await expect(recent(page)).toHaveCount(6);
  await expect(work(page)).toHaveCount(8);
  await page.getByRole('region', { name: 'Recent' }).getByRole('button', { name: 'Show more' }).click();
  await expect(page.getByRole('heading', { name: 'My work' })).toBeInViewport();
  await page.getByRole('region', { name: 'My work' }).getByRole('button', { name: /Show more/ }).click();
  await expect(work(page)).toHaveCount(10);
  await page.getByRole('region', { name: 'My work' }).getByRole('button', { name: 'Show fewer' }).click();
  await expect(work(page)).toHaveCount(8);

  // two to a row on a phone
  await page.setViewportSize({ width: 360, height: 740 });
  for (const list of [recent(page), work(page)]) {
    const [a, b, c] = await Promise.all([0, 1, 2].map(async (i) => (await list.nth(i).boundingBox())!));
    expect(b.y).toBe(a.y);
    expect(c.y).toBeGreaterThan(a.y);
  }
});
