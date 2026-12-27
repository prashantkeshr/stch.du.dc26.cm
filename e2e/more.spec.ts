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

const menu = async (page: Page, item: string) => {
  await page.getByRole('button', { name: 'Main menu' }).click();
  await page.getByRole('menuitem', { name: item }).click();
};

test('code becomes drawings: Python-style, CSS and Mermaid', async ({ page }) => {
  for (const language of ['python', 'css', 'diagram']) {
    await menu(page, 'Draw with code');
    await page.getByLabel('Code language').selectOption(language);
    await page.getByRole('button', { name: 'Draw it' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await page.screenshot({ path: `test-results/code-${language}.png` });
    await page.keyboard.press('Delete');
  }
  await menu(page, 'Draw with code');
  await page.getByLabel('Code', { exact: true }).fill('jump(3)');
  await page.getByRole('button', { name: 'Draw it' }).click();
  await expect(page.getByRole('alert')).toContainText('no command "jump"');
});

test('a GeoJSON file becomes a map that can be coloured from numbers', async ({ page }) => {
  const square = (name: string, w: number) => ({ type: 'Feature', properties: { name }, geometry: { type: 'Polygon', coordinates: [[[w, 0], [w + 1, 0], [w + 1, 1], [w, 1], [w, 0]]] } });
  await menu(page, 'Maps');
  await page.getByLabel('Map file').setInputFiles({ name: 'land.geojson', mimeType: 'application/geo+json', buffer: Buffer.from(JSON.stringify({ type: 'FeatureCollection', features: [square('West', 0), square('East', 1)] })) });
  await expect(page.locator('.layer')).toHaveCount(1);
  await menu(page, 'Maps');
  await page.getByLabel('Place values').fill('West, 1\nEast, 9');
  await page.getByRole('button', { name: 'Colour the map' }).click();
  await menu(page, 'Maps');
  await page.getByLabel('Pin name').fill('Home');
  await page.getByRole('button', { name: 'Add pin' }).click();
  await menu(page, 'Maps');
  await page.getByRole('button', { name: 'Add scale bar' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.screenshot({ path: 'test-results/map.png' });
});
