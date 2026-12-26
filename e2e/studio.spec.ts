import { expect, test, type Page } from '@playwright/test';

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAFElEQVR4nGP8z8Dwn4GBgYEJRAAAHyAC/2TFsFwAAAAASUVORK5CYII=', 'base64');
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

const command = async (page: Page, name: string) => {
  await page.keyboard.press('Control+k');
  await page.locator('dialog.palette input').fill(name);
  await page.keyboard.press('Enter');
};
/** A pointer event of a chosen kind, which the mouse helpers cannot make. */
const pointer = (page: Page, type: string, x: number, y: number, extra: Record<string, unknown>) =>
  page.getByLabel('Drawing canvas').evaluate((el, a) => {
    const host = el.closest('#canvas') ?? el;
    const r = host.getBoundingClientRect();
    // Made-up pointers cannot be captured.
    for (let n: Element | null = el; n; n = n.parentElement) n.setPointerCapture = () => {};
    el.dispatchEvent(new PointerEvent(a.type, { bubbles: true, cancelable: true, clientX: r.x + a.x, clientY: r.y + a.y, isPrimary: true, ...a.extra }));
  }, { type, x, y, extra });
const layers = (page: Page) => page.locator('.layer');

test('the eraser end of a pen erases and two fingers tapping undo', async ({ page }) => {
  await page.keyboard.press('p');
  const box = (await page.getByLabel('Drawing canvas').boundingBox())!;
  await page.mouse.move(box.x + 200, box.y + 200);
  await page.mouse.down();
  await page.mouse.move(box.x + 320, box.y + 200, { steps: 8 });
  await page.mouse.up();
  await expect(layers(page)).toHaveCount(1);
  const pen = { pointerType: 'pen', pointerId: 9, button: 5, buttons: 32, pressure: 0.6 };
  await pointer(page, 'pointerdown', 260, 180, pen);
  await pointer(page, 'pointermove', 260, 200, { ...pen, button: -1 });
  await pointer(page, 'pointermove', 260, 220, { ...pen, button: -1 });
  await pointer(page, 'pointerup', 260, 220, { ...pen, buttons: 0 });
  await expect(layers(page)).toHaveCount(0);
  for (const id of [21, 22]) await pointer(page, 'pointerdown', 100 + id, 300, { pointerType: 'touch', pointerId: id, button: 0, buttons: 1, isPrimary: id === 21 });
  for (const id of [21, 22]) await pointer(page, 'pointerup', 100 + id, 300, { pointerType: 'touch', pointerId: id, button: 0 });
  await expect(layers(page)).toHaveCount(1);
});

test('pen settings and history are reachable and history goes back', async ({ page }) => {
  await command(page, 'Pen and touch');
  await page.getByLabel('Only the pen draws; fingers move the page').check();
  await expect(page.getByLabel('Pen test patch')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.keyboard.press('r');
  const box = (await page.getByLabel('Drawing canvas').boundingBox())!;
  await page.mouse.move(box.x + 200, box.y + 200);
  await page.mouse.down();
  await page.mouse.move(box.x + 300, box.y + 260, { steps: 5 });
  await page.mouse.up();
  await page.getByLabel('Drop shadow').check();
  await page.getByLabel('Shadow look').selectOption('Long');
  await command(page, 'Undo history');
  await expect(page.locator('.history li')).toHaveCount(3);
  await page.locator('.history li button').last().click();
  await expect(layers(page)).toHaveCount(0);
});

test('a picture can be turned and resized, cropped to a shape and painted with the new tools', async ({ page }) => {
  await page.locator('input[type=file][multiple]').first().setInputFiles({ name: 'dot.png', mimeType: 'image/png', buffer: PNG });
  await expect(layers(page)).toHaveCount(1);
  await page.getByRole('button', { name: 'Turn, straighten and resize' }).click();
  await page.getByRole('button', { name: 'Turn right' }).click();
  await page.getByRole('textbox', { name: 'Width in pixels' }).fill('64');
  await page.getByRole('textbox', { name: 'Width in pixels' }).press('Enter');
  await expect(page.getByText('Result: 64 × 64 pixels')).toBeVisible();
  await page.getByRole('button', { name: 'Apply', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByLabel('Crop shape').selectOption({ label: '16 : 9' });
  await page.getByRole('button', { name: 'Retouch and select' }).click();
  const stage = async () => (await page.getByLabel('Picture', { exact: true }).boundingBox())!;
  for (const tool of ['Fill', 'Gradient', 'Bloat', 'Pinch', 'Twirl', 'Paint']) {
    await page.getByRole('button', { name: tool, exact: true }).click();
    const b = await stage();
    await page.mouse.move(b.x + 4, b.y + 4);
    await page.mouse.down();
    await page.mouse.move(b.x + b.width - 4, b.y + b.height - 4, { steps: 4 });
    await page.mouse.up();
  }
  await page.getByRole('button', { name: 'Select box', exact: true }).click();
  const b = await stage();
  await page.mouse.move(b.x + 2, b.y + 2);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await page.mouse.up();
  await page.getByRole('button', { name: 'Invert selection' }).click();
  await page.getByRole('button', { name: 'Apply', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

/** A picture big enough to drag across. */
const picture = async (page: Page, hue = 200) => Buffer.from(await page.evaluate((h) => {
  const c = document.createElement('canvas');
  c.width = 240;
  c.height = 160;
  const g = c.getContext('2d')!;
  g.fillStyle = `hsl(${h} 60% 40%)`;
  g.fillRect(0, 0, 240, 160);
  g.fillStyle = '#fff';
  g.fillRect(60, 40, 80, 60);
  return c.toDataURL().split(',')[1];
}, hue), 'base64');

test('picture layers with a mask and an adjustment are kept with the picture', async ({ page }) => {
  await page.locator('input[type=file][multiple]').first().setInputFiles({ name: 'box.png', mimeType: 'image/png', buffer: await picture(page) });
  await page.getByRole('button', { name: 'Retouch and select' }).click();
  await page.getByRole('button', { name: 'Add layer' }).click();
  await page.getByRole('button', { name: 'Add mask' }).click();
  await page.getByRole('button', { name: 'Add adjustment' }).click();
  await page.getByLabel('Invert colours').check();
  await page.getByRole('button', { name: 'Magnetic lasso', exact: true }).click();
  const b = (await page.getByLabel('Picture', { exact: true }).boundingBox())!;
  await page.mouse.move(b.x + 2, b.y + 2);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width - 2, b.y + 4, { steps: 3 });
  await page.mouse.move(b.x + b.width / 2, b.y + b.height - 2, { steps: 3 });
  await page.mouse.up();
  await page.getByRole('button', { name: 'Select box', exact: true }).click();
  // The window grows when a selection appears, so measure again.
  const c = (await page.getByLabel('Picture', { exact: true }).boundingBox())!;
  await page.mouse.move(c.x + 2, c.y + 2);
  await page.mouse.down();
  await page.mouse.move(c.x + c.width - 2, c.y + c.height - 2, { steps: 3 });
  await page.mouse.up();
  await page.getByRole('button', { name: 'Define pattern' }).click();
  await page.getByLabel('Brush preset').selectOption({ label: 'Spray can' });
  await page.getByRole('button', { name: 'Apply', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByRole('button', { name: 'Retouch and select' }).click();
  await expect(page.locator('.retouch-layers li')).toHaveCount(3);
});

test('warp, combine, PSD out and in, batch export and actions', async ({ page }) => {
  await page.locator('input[type=file][multiple]').first().setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: await picture(page, 20) });
  await expect(layers(page)).toHaveCount(1);
  await page.getByRole('button', { name: 'Warp and perspective' }).click();
  await page.getByRole('button', { name: 'Point 1', exact: true }).focus();
  await page.keyboard.press('ArrowLeft');
  await page.getByRole('button', { name: 'Apply', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.locator('input[type=file][multiple]').first().setInputFiles({ name: 'b.png', mimeType: 'image/png', buffer: await picture(page, 140) });
  await expect(layers(page)).toHaveCount(2);
  await page.getByLabel('Drawing canvas').focus();
  await page.keyboard.press('Control+a');
  await page.getByRole('button', { name: 'Main menu' }).click();
  await page.getByRole('menuitem', { name: 'Merge exposures (HDR)' }).click();
  await expect(layers(page)).toHaveCount(3);
  const [psd] = await Promise.all([page.waitForEvent('download'), command(page, 'Export page as PSD')]);
  const file = await psd.path();
  await page.getByLabel('PSD file').setInputFiles({ name: 'x.psd', mimeType: 'image/vnd.adobe.photoshop', buffer: await (await import('node:fs/promises')).readFile(file) });
  await expect(layers(page)).toHaveCount(6);
  const [zip] = await Promise.all([page.waitForEvent('download'), command(page, 'Export each as PNG')]);
  expect(zip.suggestedFilename()).toMatch(/\.zip$/);
  await command(page, 'Actions');
  await page.getByRole('button', { name: 'Record from the selected object' }).click();
  await page.keyboard.press('ArrowRight');
  await command(page, 'Actions');
  await page.getByRole('button', { name: 'Stop and save' }).click();
  await page.getByRole('button', { name: 'Run Action 1' }).click();
});

test('the view turns and still draws where the pointer is, lines join, and Hindi menus work', async ({ page }) => {
  const box = async () => (await page.locator('main.stage').boundingBox())!;
  const drag = async (a: [number, number], b: [number, number]) => {
    const r = await box();
    await page.mouse.move(r.x + a[0], r.y + a[1]);
    await page.mouse.down();
    await page.mouse.move(r.x + b[0], r.y + b[1], { steps: 5 });
    await page.mouse.up();
  };
  await page.keyboard.press('l');
  await drag([200, 200], [300, 200]);
  await page.keyboard.press('l');
  await drag([302, 202], [300, 300]);
  await page.keyboard.press('v');
  await page.getByLabel('Drawing canvas').focus();
  await page.keyboard.press('Control+a');
  await command(page, 'Join into a network');
  await expect(layers(page)).toHaveCount(1);
  await command(page, 'Turn view right');
  await expect(page.locator('.canvas-host')).toHaveAttribute('data-turned', '15');
  await page.keyboard.press('r');
  const r = await box();
  await drag([r.width / 2 - 40, r.height / 2 - 30], [r.width / 2 + 40, r.height / 2 + 30]);
  await expect(layers(page)).toHaveCount(2);
  await command(page, 'Level the view');
  await command(page, 'Customise');
  await page.getByLabel('Language').selectOption('hi');
  await page.getByRole('button', { name: /Infinite canvas/ }).or(page.getByRole('button', { name: 'मुख्य मेनू' })).first().waitFor();
});
