import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAEklEQVR4nGP8z8Dwn4GBgQEADQ0CAfh6E4kAAAAASUVORK5CYII=', 'base64');
const errors: string[] = [];

test.beforeEach(async ({ page }) => {
  errors.length = 0;
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  // Media is mocked so the suite never depends on outside services.
  const cors = { 'access-control-allow-origin': '*' };
  await page.context().route('https://senses.dhurta.org/**', (r) => r.fulfill({
    headers: cors, json: [{ id: 'px-1', type: 'photo', title: 'Test leaf', creatorName: 'Ann', thumbnail: 'https://cdn.pixabay.com/a_150.png', tags: [] }],
  }));
  await page.context().route('https://cdn.pixabay.com/**', (r) => r.fulfill({ headers: cors, contentType: 'image/png', body: PNG }));
});
test.afterEach(() => expect(errors).toEqual([]));

const objects = (page: Page) => page.locator('.layer');
async function newCanvas(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: /Infinite canvas/ }).click();
  await expect(page.getByLabel('Drawing canvas')).toBeVisible();
}
async function drag(page: Page, a: [number, number], b: [number, number]) {
  const box = (await page.getByLabel('Drawing canvas').boundingBox())!;
  await page.mouse.move(box.x + a[0], box.y + a[1]);
  await page.mouse.down();
  await page.mouse.move(box.x + b[0], box.y + b[1], { steps: 8 });
  await page.mouse.up();
}
const width = (page: Page) => page.getByRole('textbox', { name: 'W', exact: true });
const saved = (page: Page) => expect(page.locator('.save-state')).toHaveText('Saved on this device');

test('create, resize, rotate, group, undo, and survive a reload', async ({ page }) => {
  await newCanvas(page);
  await page.keyboard.press('r');
  await drag(page, [100, 100], [220, 200]);
  await expect(objects(page)).toHaveCount(1);
  await expect(width(page)).toHaveValue('120');
  await drag(page, [220, 200], [280, 240]);
  await expect(width(page)).toHaveValue('180');
  await page.getByRole('textbox', { name: 'Angle' }).fill('45');
  await page.keyboard.press('Enter');
  await page.keyboard.press('o');
  await drag(page, [400, 100], [480, 180]);
  await page.locator('.canvas-host').click({ position: { x: 20, y: 400 } });
  await page.keyboard.press('Control+a');
  await page.keyboard.press('Control+g');
  await expect(objects(page)).toHaveCount(1);
  await page.keyboard.press('Control+z');
  await expect(objects(page)).toHaveCount(2);
  await page.keyboard.press('Control+Shift+z');
  await page.keyboard.press('Delete');
  await expect(objects(page)).toHaveCount(0);
  await page.keyboard.press('Control+z');
  await saved(page);
  await page.reload();
  await expect(objects(page)).toHaveCount(1);
});

test('text, pencil, eraser and clipboard', async ({ page }) => {
  await newCanvas(page);
  await page.keyboard.press('t');
  await expect(page.getByRole('button', { name: 'Text', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await page.locator('.canvas-host').click({ position: { x: 150, y: 150 } });
  await page.getByLabel('Text content').fill('Editable words');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Editable words' })).toBeVisible();
  await page.keyboard.press('p');
  await drag(page, [100, 300], [300, 340]);
  await expect(objects(page)).toHaveCount(2);
  await page.keyboard.press('e');
  await drag(page, [200, 270], [200, 370]);
  await expect(objects(page)).toHaveCount(1);
  await page.keyboard.press('v');
  await page.getByRole('button', { name: 'Editable words' }).click();
  await page.getByRole('button', { name: 'Copy', exact: true }).click();
  await page.getByRole('button', { name: 'Paste copied objects' }).click();
  await expect(objects(page)).toHaveCount(2);
});

test('media, every export format, and reopening a project file', async ({ page }) => {
  await newCanvas(page);
  await page.getByRole('button', { name: 'Senses media library' }).click();
  await page.getByRole('button', { name: /Test leaf/ }).click();
  await expect(page.getByText('By Ann')).toBeVisible();

  for (const [format, magic] of [['png', '\x89PNG'], ['jpeg', '\xff\xd8'], ['webp', 'RIFF'], ['svg', '<svg'], ['pdf', '%PDF']]) {
    await page.getByRole('button', { name: 'Export', exact: true }).click();
    await page.getByLabel('Format').selectOption(format);
    const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: `Export ${format.toUpperCase()}` }).click()]);
    expect(readFileSync(await file.path()).subarray(0, magic.length).toString('latin1'), format).toBe(magic);
  }

  await page.getByRole('button', { name: 'Main menu' }).click();
  const [zip] = await Promise.all([page.waitForEvent('download'), page.getByRole('menuitem', { name: 'Download project (.zip)' }).click()]);
  const path = test.info().outputPath('project.dsketch.zip');
  await zip.saveAs(path);
  await page.getByRole('button', { name: 'All projects' }).click();
  await page.locator('input[type=file]').setInputFiles(path);
  await expect(page.getByRole('button', { name: /leaf/i }).first()).toBeVisible();
});

test('templates and offline reload', async ({ page, context }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /Decision flow/ }).click();
  await expect(objects(page).first()).toBeVisible();
  await page.evaluate(() => navigator.serviceWorker.ready);
  await saved(page);
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByLabel('Drawing canvas')).toBeVisible();
  await expect(objects(page).first()).toBeVisible();
  await context.setOffline(false);
});

test('dashboard rename, duplicate and delete', async ({ page }) => {
  await newCanvas(page);
  await page.getByRole('button', { name: 'All projects' }).click();
  await page.getByRole('button', { name: /Options for/ }).click();
  await page.getByRole('menuitem', { name: 'Rename' }).click();
  await page.getByLabel('Name', { exact: true }).fill('Plan A');
  await page.keyboard.press('Enter');
  await page.getByRole('button', { name: 'Options for Plan A' }).click();
  await page.getByRole('menuitem', { name: 'Duplicate' }).click();
  await expect(page.locator('.projects li')).toHaveCount(2);
  await page.getByRole('button', { name: 'Options for Plan A', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Delete' }).click();
  await page.getByRole('button', { name: 'Delete project' }).click();
  await expect(page.locator('.projects li')).toHaveCount(1);
});

test('a 5,000 object project opens and pans quickly', async ({ page }) => {
  const objects: Record<string, unknown> = {};
  for (let i = 0; i < 5000; i++) objects[`o${i}`] = { type: 'rect', x: (i % 100) * 30, y: Math.floor(i / 100) * 30, width: 24, height: 24, fill: '#2f4fe0' };
  const file = { doc: { name: 'Big', pages: [{ id: 'p', objects, order: Object.keys(objects) }] } };
  await page.goto('/');
  await page.locator('input[type=file]').setInputFiles({ name: 'big.dsketch.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(file)) });
  await expect(page.getByLabel('Drawing canvas')).toBeVisible();
  const frameMs = await page.evaluate(async () => {
    const host = document.querySelector('.canvas-host')!;
    const next = () => new Promise<number>((r) => requestAnimationFrame(r));
    await next();
    const start = await next();
    for (let i = 0; i < 30; i++) {
      host.dispatchEvent(new WheelEvent('wheel', { deltaX: 20, bubbles: true, cancelable: true }));
      await next();
    }
    return ((await next()) - start) / 31;
  });
  console.log(`average frame while panning 5,000 objects: ${frameMs.toFixed(1)} ms`);
  expect(frameMs).toBeLessThan(100);
});
