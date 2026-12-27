import { expect, test } from '@playwright/test';

const errors: string[] = [];
test.beforeEach(async ({ page }) => {
  errors.length = 0;
  await page.addInitScript(() => localStorage.setItem('dsketch:tour', 'done'));
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
});
test.afterEach(() => expect(errors).toEqual([]));

test('the page says what it is before any script runs', async ({ request }) => {
  const html = await (await request.get('/')).text();
  expect(html).toContain('<h1>Dhurta Sketch</h1>');
  expect(html).toContain('"@type":"WebSite","name":"Dhurta Sketch","url":"https://sketch.dhurta.com/"');
  expect(await (await request.get('/robots.txt')).text()).toContain('Sitemap: https://sketch.dhurta.com/sitemap.xml');
});

test('a changed shortcut works, and the drawing is listed for screen readers', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /Infinite canvas/ }).click();
  await expect(page.locator('.intro')).toHaveCount(0);
  const contents = page.getByRole('region', { name: 'Drawing contents' });
  await expect(contents).toContainText('This page is empty');
  await page.keyboard.press('r');
  const r = (await page.getByLabel('Drawing canvas').boundingBox())!;
  await page.mouse.move(r.x + 200, r.y + 200);
  await page.mouse.down();
  await page.mouse.move(r.x + 320, r.y + 280, { steps: 5 });
  await page.mouse.up();
  await expect(contents.getByRole('listitem')).toContainText(['rect, 1 of 1']);
  await page.keyboard.press('?');
  await page.getByLabel('Shortcut for Duplicate').press('Control+j');
  await page.getByRole('button', { name: 'Close' }).click();
  await page.keyboard.press('v');
  await page.keyboard.press('Control+a');
  await page.keyboard.press('Control+d');
  await expect(page.locator('.layer')).toHaveCount(1);
  await page.keyboard.press('Control+j');
  await expect(page.locator('.layer')).toHaveCount(2);
  await page.getByLabel('Ends').selectOption('square');
});

const PAGES = ['online-sketchpad', 'photo-editor', 'diagram-maker', 'vector-design', 'help', 'privacy'];

test('each topic has its own page, listed in the sitemap, even once the app works offline', async ({ page, request }) => {
  const map = await (await request.get('/sitemap.xml')).text();
  await page.goto('/');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  const titles = new Set<string>();
  for (const slug of PAGES) {
    expect(map).toContain(`https://sketch.dhurta.com/${slug}/`);
    await page.goto(`/${slug}/`);
    await expect(page.locator(`link[rel=canonical]`)).toHaveAttribute('href', `https://sketch.dhurta.com/${slug}/`);
    await expect(page.locator('h1')).toBeVisible();
    titles.add(await page.title());
  }
  expect(titles.size).toBe(PAGES.length);
  await page.getByRole('link', { name: 'Open Dhurta Sketch' }).first().click();
  await expect(page.getByRole('navigation', { name: 'About Dhurta Sketch' }).getByRole('link')).toHaveCount(PAGES.length);
});
