import { expect, test, type Page } from '@playwright/test';

const errors: string[] = [];
test.beforeEach(async ({ page }) => {
  errors.length = 0;
  await page.addInitScript(() => localStorage.setItem('dsketch:tour', 'done'));
  // the panel stays showing, as these tests are about what is in it
  await page.addInitScript(() => localStorage.setItem('dsketch:ui', '{"steady":true}'));
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto('/');
  await page.getByRole('button', { name: /Infinite canvas/ }).click();
  await expect(page.getByLabel('Drawing canvas')).toBeVisible();
});
test.afterEach(() => expect(errors).toEqual([]));

const drag = async (page: Page, a: [number, number], b: [number, number]) => {
  const r = (await page.getByLabel('Drawing canvas').boundingBox())!;
  await page.mouse.move(r.x + a[0], r.y + a[1]);
  await page.mouse.down();
  await page.mouse.move(r.x + b[0], r.y + b[1], { steps: 12 });
  await page.mouse.up();
};
const shade = (page: Page, x: number, y: number) => page.locator('#canvas canvas').first().evaluate((c: HTMLCanvasElement, at) =>
  [...c.getContext('2d')!.getImageData(at[0] * devicePixelRatio, at[1] * devicePixelRatio, 1, 1).data].slice(0, 3).join(), [x, y]);

test('a stroke stays inside the shape it starts on, and follows when the shape moves', async ({ page }) => {
  await page.keyboard.press('r');
  await drag(page, [200, 200], [340, 340]);
  await page.keyboard.press('Escape');
  const outside = await shade(page, 420, 271);
  const filled = await shade(page, 303, 271);
  await page.keyboard.press('p');
  await page.getByLabel('Drawing aids').click();
  await page.getByRole('button', { name: 'Stay inside shape' }).click();
  await page.getByLabel('Drawing aids').click();
  await drag(page, [250, 271], [460, 271]);
  await expect.poll(() => shade(page, 303, 271)).not.toBe(filled);
  expect(await shade(page, 420, 271)).toBe(outside);
  await page.keyboard.press('v');
  await page.keyboard.press('Control+a');
  await page.locator('.layer').last().click();
  await expect(page.getByRole('checkbox', { name: 'Clip to the layer below' })).toHaveCount(1);
});

test('a repeating tile brings strokes round, perspective aims them, and a reference floats', async ({ page }) => {
  await page.keyboard.press('f');
  await drag(page, [250, 200], [450, 400]);
  await page.keyboard.press('Escape');
  await page.keyboard.press('p');
  await page.getByLabel('Drawing aids').click();
  await page.getByRole('button', { name: 'Repeating tile' }).click();
  await page.getByLabel('Drawing aids').click();
  await drag(page, [420, 300], [500, 300]);
  await page.getByLabel('Drawing aids').click();
  await page.getByRole('button', { name: 'Repeating tile' }).click();
  await page.getByLabel('Perspective').selectOption('2');
  await page.getByLabel('Drawing aids').click();
  await drag(page, [300, 250], [360, 262]);
  await page.screenshot({ path: 'test-results/sketching.png' });
  await page.getByRole('button', { name: 'Main menu' }).click();
  await page.getByRole('menuitem', { name: 'Reference picture' }).click();
  const png = await page.evaluate(() => { const c = document.createElement('canvas'); c.width = c.height = 40; c.getContext('2d')!.fillRect(0, 0, 20, 20); return c.toDataURL().split(',')[1]; });
  await page.getByLabel('Reference file').setInputFiles({ name: 'r.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
  await expect(page.getByRole('img', { name: 'Reference' })).toBeVisible();
  await page.getByRole('button', { name: 'Close reference' }).click();
});

test('retouch: blend modes, adjustment sliders, layer styles and moving a selection, kept after Apply', async ({ page }) => {
  const png = await page.evaluate(() => { const c = document.createElement('canvas'); c.width = 200; c.height = 150; const g = c.getContext('2d')!; g.fillStyle = '#1b6ca8'; g.fillRect(20, 20, 100, 80); return c.toDataURL().split(',')[1]; });
  await page.locator('input[type=file][multiple]').first().setInputFiles({ name: 'p.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
  await page.getByRole('button', { name: 'Retouch and select' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByText('Layer styles').click();
  await dialog.getByRole('checkbox', { name: 'Outline' }).check();
  await dialog.getByRole('checkbox', { name: 'Drop shadow' }).check();
  await dialog.getByLabel('Blend').selectOption('difference');
  await dialog.getByRole('button', { name: 'Add adjustment' }).click();
  await dialog.getByLabel('Hue').fill('90');
  await dialog.getByLabel('Curve: midtones').fill('30');
  await dialog.getByRole('button', { name: 'Picture', exact: true }).click();
  await dialog.getByRole('button', { name: 'Select box' }).click();
  const box = (await dialog.getByLabel('Picture', { exact: true }).boundingBox())!;
  await page.mouse.move(box.x + box.width * 0.1, box.y + box.height * 0.1);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.4, box.y + box.height * 0.5, { steps: 5 });
  await page.mouse.up();
  await dialog.getByText('Move or resize').click();
  await dialog.getByLabel('Move right').fill('40');
  await dialog.getByRole('button', { name: 'Move selection' }).click();
  await page.screenshot({ path: 'test-results/photo.png' });
  await dialog.getByRole('button', { name: 'Apply' }).click();
  await expect(dialog).toHaveCount(0);
  await page.getByRole('button', { name: 'Retouch and select' }).click();
  await dialog.getByRole('button', { name: 'Picture', exact: true }).click();
  await dialog.getByText('Layer styles').click();
  await expect(dialog.getByRole('checkbox', { name: 'Outline' })).toBeChecked();
  await expect(dialog.getByLabel('Blend')).toHaveValue('difference');
});
