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

test('solids, depth and isometric lines', async ({ page }) => {
  await menu(page, '3D shapes and depth');
  await page.getByLabel('Solid', { exact: true }).selectOption('torus');
  await page.getByRole('button', { name: 'Add to board' }).click();
  await expect(page.locator('.layer')).toHaveCount(1);
  await page.keyboard.press('Delete');
  await page.keyboard.press('r');
  const r = (await page.getByLabel('Drawing canvas').boundingBox())!;
  await page.mouse.move(r.x + 200, r.y + 250);
  await page.mouse.down();
  await page.mouse.move(r.x + 320, r.y + 350, { steps: 6 });
  await page.mouse.up();
  await menu(page, '3D shapes and depth');
  await page.getByRole('button', { name: 'Add depth' }).click();
  await expect(page.locator('.layer')).toHaveCount(3);
  await page.keyboard.press('Escape');
  await page.keyboard.press('p');
  await page.getByLabel('Drawing aids').click();
  await page.getByLabel('Perspective').selectOption('iso');
  await page.getByLabel('Drawing aids').click();
  await page.mouse.move(r.x + 420, r.y + 350);
  await page.mouse.down();
  await page.mouse.move(r.x + 520, r.y + 300, { steps: 6 });
  await page.mouse.up();
  await page.screenshot({ path: 'test-results/solid.png' });
});

test('figure references, onion skin and frames to a GIF', async ({ page }) => {
  await menu(page, 'Figure and head references');
  await page.getByLabel('Pose').selectOption('Running');
  await page.getByRole('button', { name: 'Add to board' }).click();
  await expect(page.locator('.layer')).toHaveCount(1);
  await page.screenshot({ path: 'test-results/figure.png' });
  await page.getByRole('button', { name: 'Add page' }).click();
  await page.keyboard.press('p');
  await page.getByLabel('Drawing aids').click();
  await page.getByRole('button', { name: 'Onion skin' }).click();
  await page.getByLabel('Drawing aids').click();
  const r = (await page.getByLabel('Drawing canvas').boundingBox())!;
  await page.mouse.move(r.x + 150, r.y + 300);
  await page.mouse.down();
  await page.mouse.move(r.x + 250, r.y + 330, { steps: 6 });
  await page.mouse.up();
  await page.screenshot({ path: 'test-results/onion.png' });
  await menu(page, 'Replay, video and recording');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Save frames as GIF' }).click();
  expect((await download).suggestedFilename()).toBe('animation.gif');
});

test('a picture becomes a brush tip for wet paint', async ({ page }) => {
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
  await page.locator('input[type=file][accept*="image"]').first().setInputFiles({ name: 'dot.png', mimeType: 'image/png', buffer: png });
  await expect(page.locator('.layer')).toHaveCount(1);
  await page.getByRole('button', { name: 'Retouch and select' }).click();
  await page.getByText('More brush options').click();
  await page.getByLabel('Import brush tip').setInputFiles({ name: 'leaf.png', mimeType: 'image/png', buffer: png });
  await expect(page.getByLabel('Brush tip', { exact: true })).toContainText('leaf');
  await page.getByLabel('Wetness').fill('60');
});

test('TIFF in and out, layer folders, curve, filters, channels and quick select', async ({ page }) => {
  // A 2 by 1 TIFF: a red pixel and a blue one.
  const tags = [[256, 4, 1, 2], [257, 4, 1, 1], [258, 3, 1, 8], [262, 3, 1, 2], [273, 4, 1, 8], [277, 3, 1, 4], [278, 4, 1, 1], [279, 4, 1, 8]];
  const tif = Buffer.alloc(16 + 2 + tags.length * 12 + 4);
  tif.write('II'); tif.writeUInt16LE(42, 2); tif.writeUInt32LE(16, 4);
  tif.set([255, 0, 0, 255, 0, 0, 255, 255], 8);
  tif.writeUInt16LE(tags.length, 16);
  tags.forEach(([tag, type, count, value], i) => { const at = 18 + i * 12; tif.writeUInt16LE(tag, at); tif.writeUInt16LE(type, at + 2); tif.writeUInt32LE(count, at + 4); tif.writeUInt32LE(value, at + 8); });
  await page.locator('input[type=file][accept*="image"]').first().setInputFiles({ name: 'two.tif', mimeType: 'image/tiff', buffer: tif });
  await expect(page.locator('.layer')).toHaveCount(1);
  await page.getByRole('button', { name: 'Retouch and select' }).click();
  await page.getByText('Live filters').click();
  await page.getByLabel('Vignette').fill('40');
  await page.getByLabel('Folder name').fill('Base');
  await page.getByLabel('Folder name').press('Enter');
  await expect(page.getByLabel('Show folder Base')).toBeChecked();
  await page.getByRole('button', { name: 'Add adjustment' }).click();
  await page.getByText('Curve', { exact: true }).click();
  await page.getByRole('button', { name: 'Add a point' }).click();
  await page.getByLabel('Show channel').selectOption('1');
  await page.getByRole('button', { name: 'Select from this channel' }).click();
  await page.getByRole('button', { name: 'Quick select' }).click();
  await page.getByLabel('Picture', { exact: true }).click();
  await page.screenshot({ path: 'test-results/layers.png' });
  await page.getByRole('button', { name: 'Apply' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByRole('button', { name: 'Retouch and select' }).click();
  await expect(page.getByLabel('Show folder Base')).toBeChecked();
  await page.keyboard.press('Escape');
  for (const [item, file] of [['Export page as CMYK TIFF', /-cmyk\.tif$/], ['Export page as PSD', /\.psd$/]] as const) {
    const download = page.waitForEvent('download');
    await menu(page, item);
    expect((await download).suggestedFilename()).toMatch(file);
  }
});

test('warped lettering, and a mesh gradient painted inside a shape', async ({ page }) => {
  await menu(page, 'Warp text');
  await page.getByLabel('Warp shape').selectOption('Arch');
  await expect(page.getByRole('button', { name: 'Add to board' })).toBeEnabled();
  await page.getByRole('button', { name: 'Add to board' }).click();
  await expect(page.locator('.layer')).toHaveCount(1);
  await page.screenshot({ path: 'test-results/warp.png' });
  await page.keyboard.press('Delete');
  await page.keyboard.press('o');
  const r = (await page.getByLabel('Drawing canvas').boundingBox())!;
  await page.mouse.move(r.x + 200, r.y + 200);
  await page.mouse.down();
  await page.mouse.move(r.x + 420, r.y + 400, { steps: 6 });
  await page.mouse.up();
  await menu(page, 'Mesh gradient');
  await page.getByRole('button', { name: 'Add to board' }).click();
  await expect(page.locator('.layer')).toHaveCount(2);
  await page.screenshot({ path: 'test-results/mesh.png' });
});
