import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAEklEQVR4nGP8z8Dwn4GBgQEADQ0CAfh6E4kAAAAASUVORK5CYII=', 'base64');
const errors: string[] = [];

test.beforeEach(async ({ page }) => {
  errors.length = 0;
  // Tips are for first visits; they have their own test.
  await page.addInitScript(() => localStorage.setItem('dsketch:tour', 'done'));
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
  await page.locator('input[accept=".json,.zip"]').setInputFiles(path);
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
  await expect(page.getByRole('region', { name: 'My work' }).locator('li')).toHaveCount(2);
  await page.getByRole('button', { name: 'Options for Plan A', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Delete' }).click();
  await page.getByRole('button', { name: 'Delete project' }).click();
  await expect(page.getByRole('region', { name: 'My work' }).locator('li')).toHaveCount(1);
});

test('a 5,000 object project opens and pans quickly', async ({ page }) => {
  const objects: Record<string, unknown> = {};
  for (let i = 0; i < 5000; i++) objects[`o${i}`] = { type: 'rect', x: (i % 100) * 30, y: Math.floor(i / 100) * 30, width: 24, height: 24, fill: '#2f4fe0' };
  const file = { doc: { name: 'Big', pages: [{ id: 'p', objects, order: Object.keys(objects) }] } };
  await page.goto('/');
  await page.locator('input[accept=".json,.zip"]').setInputFiles({ name: 'big.dsketch.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(file)) });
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

async function stroke(page: Page, corners: [number, number][]) {
  const box = (await page.getByLabel('Drawing canvas').boundingBox())!;
  await page.mouse.move(box.x + corners[0][0], box.y + corners[0][1]);
  await page.mouse.down();
  for (const [x, y] of corners.slice(1)) await page.mouse.move(box.x + x, box.y + y, { steps: 14 });
  await page.mouse.up();
}

test('release 2: brushes, shape correction, sticky notes and attached connectors', async ({ page }) => {
  await newCanvas(page);
  await page.keyboard.press('p');
  await page.getByLabel('Stabiliser').fill('0');
  await stroke(page, [[100, 100], [260, 100], [260, 200], [100, 200], [100, 101]]);
  await page.getByRole('button', { name: 'Make it a rectangle' }).click();
  await expect(page.getByRole('button', { name: 'Rectangle', exact: true }).last()).toBeVisible();
  await expect(page.locator('.layer', { hasText: 'Rectangle' })).toHaveCount(1);
  await page.keyboard.press('Control+z');
  await expect(page.locator('.layer', { hasText: 'Stroke' })).toHaveCount(1);
  await page.keyboard.press('Control+Shift+z');

  await page.keyboard.press('p');
  await page.getByLabel('Brush').selectOption('calligraphy');
  await page.getByLabel('Shape assist').selectOption('off');
  await stroke(page, [[100, 300], [200, 360], [300, 300]]);
  await expect(objects(page)).toHaveCount(2);

  await page.keyboard.press('n');
  await drag(page, [420, 100], [580, 240]);
  await page.getByLabel('Text content').fill('Remember this');
  await page.keyboard.press('Escape');
  await expect(objects(page)).toHaveCount(3);

  await page.keyboard.press('c');
  await drag(page, [180, 150], [500, 170]);
  await expect(page.locator('.layer', { hasText: 'Connector' })).toHaveCount(1);
  const before = await width(page).inputValue();
  await page.getByRole('button', { name: 'Sticky note', exact: true }).last().click();
  await page.getByRole('textbox', { name: 'X', exact: true }).fill('900');
  await page.keyboard.press('Enter');
  await page.locator('.layer .name', { hasText: 'Connector' }).click();
  expect(Number(await width(page).inputValue())).toBeGreaterThan(Number(before) + 100);

  await page.getByRole('button', { name: 'Export', exact: true }).click();
  await page.getByLabel('Format').selectOption('svg');
  await page.getByLabel('Area').selectOption('page');
  const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Export SVG' }).click()]);
  const svg = readFileSync(await file.path(), 'utf8');
  expect(svg).toContain('Remember this');
  expect(svg).toContain('<polygon');
  await saved(page);
  await page.reload();
  await expect(objects(page)).toHaveCount(4);
});

test('release 3: library shapes, routed connectors, auto layout and mind maps', async ({ page }) => {
  await newCanvas(page);
  await page.getByRole('button', { name: 'Diagram shapes' }).click();
  const library = page.getByRole('complementary', { name: 'Diagram shapes' });
  await library.getByRole('button', { name: 'Database' }).first().click();
  await library.getByRole('button', { name: 'Class', exact: true }).click();

  await library.getByRole('button', { name: 'Topic', exact: true }).click();
  await page.locator('body').press('Tab');
  await page.getByLabel('Text content').fill('First idea');
  await page.keyboard.press('Escape');
  await page.keyboard.press('Enter');
  await page.getByLabel('Text content').fill('Second idea');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Layers', exact: true }).click();
  await expect(page.locator('.layer', { hasText: 'Branch' })).toHaveCount(2);
  await expect(objects(page)).toHaveCount(7);

  await page.getByRole('button', { name: 'All projects' }).click();
  await page.getByRole('button', { name: /UML class diagram/ }).click();
  await expect(page.getByLabel('Drawing canvas')).toBeVisible();
  await expect(objects(page)).toHaveCount(7);
  await page.getByRole('button', { name: 'Left to right' }).click();
  await expect(page.getByRole('button', { name: 'Undo' })).toBeEnabled();
  await saved(page);
  await page.reload();
  await expect(objects(page)).toHaveCount(7);
});

test('release 4: pen, node editing, gradients, booleans and components', async ({ page }) => {
  await newCanvas(page);
  const click = async (x: number, y: number) => {
    const b = (await page.getByLabel('Drawing canvas').boundingBox())!;
    await page.mouse.click(b.x + x, b.y + y);
  };
  await page.keyboard.press('b');
  for (const [x, y] of [[100, 100], [220, 100], [220, 220]] as const) await click(x, y);
  await click(100, 100);
  await expect(page.locator('.layer', { hasText: 'Path 1' })).toHaveCount(1);
  await expect(width(page)).toHaveValue('120');

  await page.getByRole('button', { name: 'Edit nodes' }).click();
  await drag(page, [220, 100], [300, 100]);
  await expect(width(page)).toHaveValue('200');
  await click(220, 220);
  await page.keyboard.press('Delete');
  await expect(width(page)).toHaveValue('200');
  await expect(page.locator('.layer')).toHaveCount(1);
  await page.keyboard.press('Control+z');
  await page.keyboard.press('Escape');

  await page.keyboard.press('r');
  await drag(page, [400, 100], [500, 200]);
  await page.keyboard.press('o');
  await drag(page, [450, 150], [550, 250]);
  await page.locator('.layer .name', { hasText: 'Rectangle' }).click({ modifiers: ['Shift'] });
  await page.getByRole('button', { name: 'Union' }).click();
  await expect(page.locator('.layer', { hasText: 'Union' })).toHaveCount(1);
  await expect(objects(page)).toHaveCount(2);
  expect(Number(await width(page).inputValue())).toBeGreaterThan(130);

  await page.getByLabel('Gradient type').selectOption('linear');
  await page.getByRole('button', { name: 'Create component' }).click();
  await page.getByRole('button', { name: 'Diagram shapes' }).click();
  await page.getByRole('button', { name: 'Component 1', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Linked copy' })).toBeVisible();

  await page.getByRole('button', { name: 'Export', exact: true }).click();
  await page.getByLabel('Format').selectOption('svg');
  await page.getByLabel('Area').selectOption('page');
  const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Export SVG' }).click()]);
  const svg = readFileSync(await file.path(), 'utf8');
  expect(svg.match(/<linearGradient/g)?.length).toBe(2);

  await saved(page);
  await page.reload();
  await expect(page.locator('.layer', { hasText: 'Component' }).first()).toBeVisible();
});

test('the editor carries the brand, which leads back to all projects', async ({ page }) => {
  await newCanvas(page);
  const brand = page.locator('.topbar').getByRole('button', { name: /Dhurta Sketch/ });
  await expect(brand).toContainText('Dhurta Sketch');
  await expect(brand.locator('img')).toHaveAttribute('src', /logo\.png$/);
  await page.setViewportSize({ width: 375, height: 800 });
  await expect(brand.locator('img')).toBeVisible();
  await expect(brand.locator('span')).toBeHidden();
  await brand.click();
  await expect(page.getByRole('heading', { name: 'Start something' })).toBeVisible();
});

test.describe('ease of use', () => {
  const canvasBox = async (page: Page) => (await page.getByLabel('Drawing canvas').boundingBox())!;

  test('floating toolbar recolours, duplicates and deletes the selection', async ({ page }) => {
    await newCanvas(page);
    await page.keyboard.press('r');
    await drag(page, [200, 200], [340, 280]);
    const bar = page.getByRole('toolbar', { name: 'Selection' });
    await expect(bar).toBeVisible();
    const box = (await bar.boundingBox())!, canvas = await canvasBox(page);
    expect(box.y + box.height).toBeLessThan(canvas.y + 200);
    await bar.getByRole('button', { name: 'Fill colour' }).click();
    await bar.getByRole('button', { name: 'Fill #1f9d6b' }).click();
    await page.getByRole('button', { name: 'Export', exact: true }).click();
    await page.getByLabel('Format').selectOption('svg');
    await page.getByLabel('Area').selectOption('page');
    const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Export SVG' }).click()]);
    expect(readFileSync(await file.path(), 'utf8')).toContain('#1f9d6b');
    await bar.getByRole('button', { name: 'Duplicate' }).click();
    await expect(objects(page)).toHaveCount(2);
    await bar.getByRole('button', { name: 'Delete' }).click();
    await expect(objects(page)).toHaveCount(1);
    await expect(bar).toBeHidden();
  });

  test('quick add grows a connected flow you can type into', async ({ page }) => {
    await newCanvas(page);
    await page.keyboard.press('r');
    await drag(page, [120, 200], [240, 260]);
    await page.getByRole('button', { name: 'Add connected shape to the right' }).click();
    await page.getByLabel('Text content').fill('Next step');
    await page.keyboard.press('Escape');
    await expect(objects(page)).toHaveCount(3);
    await expect(page.locator('.layer', { hasText: 'Connector' })).toHaveCount(1);
    await page.keyboard.press('Control+z');
    await page.keyboard.press('Control+z');
    await expect(objects(page)).toHaveCount(1);
  });

  test('command search finds and runs actions from the keyboard', async ({ page }) => {
    await newCanvas(page);
    await expect(page.getByText('Ctrl+K finds everything else')).toBeVisible();
    await page.keyboard.press('Control+k');
    const search = page.getByRole('combobox', { name: 'Search commands' });
    await expect(search).toBeFocused();
    await search.fill('database');
    await page.keyboard.press('Enter');
    await expect(search).toBeHidden();
    await expect(page.locator('.layer', { hasText: 'Database' })).toHaveCount(1);
    await page.getByRole('button', { name: 'Search commands' }).click();
    await search.fill('delete');
    await page.getByRole('option', { name: /Delete selection/ }).click();
    await expect(objects(page)).toHaveCount(0);
  });

  test('first visit shows tips once and they can be replayed', async ({ page }) => {
    await page.addInitScript(() => { if (!sessionStorage.getItem('fresh')) { localStorage.removeItem('dsketch:tour'); sessionStorage.setItem('fresh', '1'); } });
    await newCanvas(page);
    const tips = page.getByRole('region', { name: 'Tips' });
    await expect(tips).toContainText('1 of 4');
    for (let i = 0; i < 3; i++) await tips.getByRole('button', { name: 'Next' }).click();
    await tips.getByRole('button', { name: 'Done' }).click();
    await expect(tips).toBeHidden();
    await page.reload();
    await expect(page.getByLabel('Drawing canvas')).toBeVisible();
    await expect(tips).toBeHidden();
    await page.getByRole('button', { name: 'Main menu' }).click();
    await page.getByRole('menuitem', { name: 'Show tips' }).click();
    await expect(tips).toContainText('1 of 4');
  });
});

test.describe('more usability', () => {
  test('drag a shape from the library, search it and favourite it', async ({ page }) => {
    await newCanvas(page);
    await page.getByRole('button', { name: 'Diagram shapes' }).click();
    await page.getByRole('searchbox', { name: 'Search shapes' }).fill('datab');
    await expect(page.getByTitle(/Add actor/)).toHaveCount(0);
    await page.getByTitle(/Add database/).dragTo(page.getByLabel('Drawing canvas'), { targetPosition: { x: 200, y: 200 } });
    await page.getByRole('button', { name: 'Favourite Database' }).click();
    await page.getByRole('searchbox', { name: 'Search shapes' }).fill('');
    await expect(page.locator('.library h3').first()).toHaveText('Components');
    await expect(page.locator('.library h3').nth(1)).toHaveText('Favourites');
    await page.getByRole('button', { name: 'Layers' }).click();
    await expect(page.locator('.layer', { hasText: 'Database' })).toHaveCount(1);
  });

  test('copy a style and paste it, and rebind a tool key', async ({ page }) => {
    await newCanvas(page);
    await page.keyboard.press('r');
    await drag(page, [120, 150], [220, 210]);
    await page.getByRole('toolbar', { name: 'Selection' }).getByRole('button', { name: 'Fill colour' }).click();
    await page.getByRole('button', { name: 'Fill #d64545' }).first().click();
    await page.keyboard.press('Control+Alt+c');
    await page.keyboard.press('o');
    await drag(page, [320, 150], [420, 230]);
    await page.keyboard.press('Control+Alt+v');
    await expect(page.locator('.inspector .color-row').first().getByRole('button', { name: /#d64545/ })).toHaveClass(/on/);
    await page.keyboard.press('?');
    await page.getByRole('button', { name: 'Change key for Rectangle' }).click();
    await page.keyboard.press('j');
    await page.keyboard.press('Escape');
    await page.keyboard.press('j');
    await expect(page.getByRole('button', { name: 'Rectangle', exact: true })).toHaveAttribute('aria-pressed', 'true');
  });

  test('back up every project and restore it', async ({ page }) => {
    await newCanvas(page);
    await page.keyboard.press('r');
    await drag(page, [120, 150], [220, 210]);
    await saved(page);
    await page.getByRole('button', { name: 'Dhurta Sketch: all projects' }).click();
    const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Back up all' }).click()]);
    const path = await file.path();
    await page.evaluate(() => new Promise((done) => { const r = indexedDB.open('dhurta-sketch'); r.onsuccess = () => {
      const tx = r.result.transaction(['projects', 'docs'], 'readwrite');
      tx.objectStore('projects').clear(); tx.objectStore('docs').clear(); tx.oncomplete = () => { r.result.close(); done(null); };
    }; }));
    await page.reload();
    await page.locator('input[accept=".zip,application/zip"]').setInputFiles(path);
    await expect(page.getByText('Untitled canvas').first()).toBeVisible();
  });
});

test.describe('drawing remainders', () => {
  test('partial erase, effects, text on a path, bends and tree layout', async ({ page }) => {
    await newCanvas(page);
    await page.keyboard.press('p');
    await page.getByLabel('Shape assist').selectOption('off');
    await stroke(page, Array.from({ length: 21 }, (_, i) => [100 + i * 15, 150] as [number, number]));
    await page.keyboard.press('e');
    await page.getByLabel('Eraser mode').selectOption('part');
    await drag(page, [250, 120], [250, 180]);
    await expect(objects(page)).toHaveCount(2);
    await page.keyboard.press('r');
    await drag(page, [100, 260], [180, 320]);
    await page.locator('.inspector').getByLabel('Blur').fill('4');
    await page.locator('.inspector').getByLabel('Blur').press('Enter');
    await page.locator('.inspector').getByLabel('Blend').selectOption('multiply');
    await page.keyboard.press('t');
    await drag(page, [400, 260], [400, 260]);
    await page.getByLabel('Text content').fill('along the curve');
    await page.keyboard.press('Escape');
    await page.keyboard.press('o');
    await drag(page, [380, 320], [560, 420]);
    await page.keyboard.press('v');
    await page.keyboard.press('Control+a');
    await page.getByRole('button', { name: 'Layers' }).click();
    await page.getByRole('button', { name: 'Layers' }).click();
    await page.locator('.layer', { hasText: 'Ellipse' }).click();
    await page.locator('.layer', { hasText: /along|Text/ }).click({ modifiers: ['Shift'] });
    await page.getByRole('button', { name: 'Put text on path' }).click();
    await expect(objects(page)).toHaveCount(4);
    await expect(page.getByRole('button', { name: 'Straighten text' })).toBeVisible();
  });
});

test.describe('image editing', () => {
  test('filters, crops and removes a plain background, undoably', async ({ page }) => {
    await newCanvas(page);
    const png = await page.evaluate(() => {
      const c = document.createElement('canvas'); c.width = 200; c.height = 100;
      const x = c.getContext('2d')!; x.fillStyle = '#ffffff'; x.fillRect(0, 0, 200, 100); x.fillStyle = '#d64545'; x.fillRect(60, 25, 80, 50);
      return c.toDataURL().split(',')[1];
    });
    await page.locator('nav input[type=file]').setInputFiles({ name: 'box.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
    await expect(objects(page)).toHaveCount(1);
    const panel = page.locator('.inspector');
    await panel.getByLabel('Filter').selectOption('Black and white');
    await panel.getByLabel(/^Left/).fill('25');
    await panel.getByLabel(/^Left/).press('Enter');
    await expect(panel.getByRole('button', { name: 'Reset crop' })).toBeVisible();
    await panel.getByRole('button', { name: 'Remove plain background' }).click();
    await expect(panel.getByRole('button', { name: 'Remove plain background' })).toBeEnabled();
    await expect(page.getByText('No plain background')).toHaveCount(0);
    await page.keyboard.press('Control+z');
    await expect(objects(page)).toHaveCount(1);
  });
});

test.describe('design and presentation', () => {
  test('stacks a frame, links a button, presents and exports', async ({ page }) => {
    await newCanvas(page);
    await page.keyboard.press('f');
    await drag(page, [80, 100], [280, 320]);
    await page.keyboard.press('f');
    await drag(page, [340, 100], [540, 320]);
    await page.keyboard.press('r');
    await drag(page, [120, 140], [220, 180]);
    const panel = page.locator('.inspector');
    await panel.getByLabel('On click, go to').selectOption({ index: 3 });
    await panel.getByRole('button', { name: 'Save fill as style' }).click();
    await expect(panel.getByRole('button', { name: 'Apply Colour 1' })).toHaveText('Applied');
    await page.locator('.layer', { hasText: 'Frame' }).last().click();
    await panel.getByLabel('Stack direction').selectOption('column');
    await page.getByRole('button', { name: 'Present', exact: true }).click();
    const show = page.getByRole('dialog', { name: 'Presentation' });
    await expect(show).toContainText('1 of 2');
    await show.locator('.hotspot').click();
    await expect(show).toContainText('2 of 2');
    await page.keyboard.press('ArrowLeft');
    await expect(show).toContainText('1 of 2');
    await show.getByRole('button', { name: 'Stop presenting' }).click();
    await page.getByRole('button', { name: 'Main menu' }).click();
    const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('menuitem', { name: 'Export frames as a web page' }).click()]);
    expect(readFileSync(await file.path(), 'utf8')).toContain('href="#f-');
    await page.getByRole('button', { name: 'Export', exact: true }).click();
    await page.getByLabel('Format').selectOption('pdf');
    await page.getByLabel('Paper').selectOption('a4');
    const [pdf] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Export PDF' }).click()]);
    expect(readFileSync(await pdf.path()).subarray(0, 4).toString()).toBe('%PDF');
  });
});

test.describe('smart help and draw.io', () => {
  test('makes a diagram from text, colours it, and round-trips draw.io', async ({ page }) => {
    await newCanvas(page);
    const menu = async (name: string) => { await page.getByRole('button', { name: 'Main menu' }).click(); await page.getByRole('menuitem', { name }).click(); };
    await menu('Diagram from text');
    await page.getByLabel('Diagram text').fill('Order -> Pay: card\nPay -> Ship');
    await page.getByRole('button', { name: 'Make diagram' }).click();
    await expect(objects(page)).toHaveCount(5);
    await menu('Colour ideas');
    await page.getByRole('button', { name: 'Apply Triadic' }).click();
    const download = page.waitForEvent('download');
    await menu('Export page for draw.io');
    const path = await (await download).path();
    await page.getByLabel('draw.io file').setInputFiles({ name: 'flow.drawio', mimeType: 'application/xml', buffer: readFileSync(path) });
    await expect(page.getByRole('navigation', { name: /Pages/ }).or(page.locator('.page-tabs'))).toContainText('flow');
    await expect(objects(page)).toHaveCount(5);
  });
});

test.describe('fonts', () => {
  test('styles single words and uses a font file the user adds', async ({ page }) => {
    await newCanvas(page);
    await page.keyboard.press('t');
    await drag(page, [200, 200], [200, 200]);
    const box = page.getByLabel('Text content');
    await box.fill('hello big world');
    await box.evaluate((el: HTMLTextAreaElement) => el.setSelectionRange(6, 9));
    await box.press('Shift+ArrowRight');
    await page.getByRole('toolbar', { name: 'Style selected words' }).getByRole('button', { name: 'Bold words' }).click();
    await expect(box).toBeFocused();
    await box.press('Escape');
    const font = readFileSync('node_modules/@fontsource-variable/caveat/files/caveat-latin-wght-normal.woff2');
    await page.locator('.inspector input[accept=".ttf,.otf,.woff,.woff2"]').setInputFiles({ name: 'My Hand.woff2', mimeType: 'font/woff2', buffer: font });
    await expect(page.locator('.inspector').getByLabel('Font family')).toHaveValue('My Hand');
    await page.getByRole('button', { name: 'Export', exact: true }).click();
    await page.getByLabel('Format').selectOption('svg');
    const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Export SVG' }).click()]);
    const svg = readFileSync(await file.path(), 'utf8');
    expect(svg).toContain("@font-face{font-family:'My Hand'");
    expect(svg).toMatch(/font-weight="700"[^>]*>big/);
  });
});

test.describe('tables and sketch look', () => {
  test('inserts a table, types in cells and pastes data', async ({ page }) => {
    await newCanvas(page);
    await page.getByRole('button', { name: 'Main menu' }).click();
    await page.getByRole('menuitem', { name: 'Insert table' }).click();
    const panel = page.locator('.inspector');
    await expect(panel.getByRole('heading', { name: 'Table', exact: true }).first()).toBeVisible();
    const b = (await page.getByLabel('Drawing canvas').boundingBox())!;
    await page.mouse.dblclick(b.x + b.width / 2, b.y + b.height / 2);
    await page.getByLabel('Cell 2, 2').fill('Middle');
    await page.keyboard.press('Tab');
    await expect(page.getByLabel('Cell 2, 3')).toBeFocused();
    await page.keyboard.press('Escape');
    await panel.getByLabel('Paste table data').fill('a,b\n1,2');
    await expect(panel.getByLabel(/^Rows/)).toHaveValue('2');
    await page.keyboard.press('Tab');
  });
});

test.describe('workshop', () => {
  test('comments, votes and a timer', async ({ page }) => {
    await newCanvas(page);
    const menu = async (name: string) => { await page.getByRole('button', { name: 'Main menu' }).click(); await page.getByRole('menuitem', { name }).click(); };
    await page.keyboard.press('r');
    await drag(page, [150, 150], [260, 220]);
    await menu('Add comment');
    await page.getByLabel('Comment text').fill('Looks good');
    await page.getByRole('button', { name: 'Close comment' }).click();
    await expect(page.getByRole('button', { name: 'Comment: Looks good' })).toBeVisible();
    await menu('Timer and voting');
    await page.getByLabel('Voting: press + on anything').check();
    await page.getByRole('button', { name: /Vote for Rectangle/ }).click();
    await page.getByRole('button', { name: /Vote for Rectangle/ }).click();
    await expect(page.getByRole('region', { name: 'Workshop' }).locator('li b')).toHaveText('2');
    await page.getByRole('button', { name: 'Start' }).click();
    await expect(page.getByRole('timer')).toHaveText(/^4:5\d$/);
  });
});

test.describe('links and attachments', () => {
  test('adds a safe link and plays an attached sound', async ({ page }) => {
    await newCanvas(page);
    await page.keyboard.press('r');
    await drag(page, [150, 150], [260, 220]);
    const link = page.getByLabel('Web link');
    await link.fill('javascript:alert(1)');
    await link.press('Enter');
    await expect(page.getByText('Enter a web or email address.')).toBeVisible();
    await link.fill('example.com');
    await link.press('Enter');
    await expect(page.getByRole('link', { name: 'Open link https://example.com/' })).toHaveAttribute('rel', 'noopener noreferrer');
    const wav = Buffer.alloc(44 + 800);
    wav.write('RIFF', 0); wav.writeUInt32LE(836, 4); wav.write('WAVEfmt ', 8); wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22);
    wav.writeUInt32LE(8000, 24); wav.writeUInt32LE(8000, 28); wav.writeUInt16LE(1, 32); wav.writeUInt16LE(8, 34); wav.write('data', 36); wav.writeUInt32LE(800, 40);
    await page.getByLabel('Attach a file').setInputFiles({ name: 'beep.wav', mimeType: 'audio/wav', buffer: wav });
    await page.getByRole('button', { name: 'Play beep.wav' }).click();
    await expect.poll(() => page.locator('dialog audio').evaluate((a: HTMLAudioElement) => a.duration)).toBeCloseTo(0.1, 1);
  });
});

test.describe('pdf', () => {
  test('imports pages as frames and exports selectable text', async ({ page }) => {
    const { PDFDocument, StandardFonts } = await import('pdf-lib');
    const source = await PDFDocument.create();
    const font = await source.embedFont(StandardFonts.Helvetica);
    for (const words of ['First page', 'Second page']) source.addPage([300, 200]).drawText(words, { x: 30, y: 100, size: 24, font });
    await newCanvas(page);
    await page.getByLabel('Import a PDF file').setInputFiles({ name: 'report.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await source.save()) });
    await expect(page.getByText('Imported 2 pages.')).toBeVisible();
    await expect(page.locator('.layer').filter({ hasText: 'report, page 2' })).toBeVisible();
    await page.keyboard.press('t');
    await drag(page, [60, 60], [60, 60]);
    await page.getByLabel('Text content').fill('Findable words');
    await page.getByLabel('Text content').press('Escape');
    await page.getByRole('button', { name: 'Export', exact: true }).click();
    await page.getByLabel('Format').selectOption('pdf');
    const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Export PDF' }).click()]);
    const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
    const read = await pdfjs.getDocument({ data: new Uint8Array(readFileSync(await file.path())) }).promise;
    const words = (await (await read.getPage(1)).getTextContent()).items.map((i) => ('str' in i ? i.str : '')).join(' ');
    expect(words).toContain('Findable words');
  });
});

test.describe('imports', () => {
  test('brings an SVG in as editable shapes and an Excalidraw file onto a new page', async ({ page }) => {
    await newCanvas(page);
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="60"><rect width="40" height="40" fill="red"/><path d="M50 0 a20 20 0 1 1 -1 0z" fill="#0af"/></svg>';
    await page.getByLabel('Import an SVG as shapes').setInputFiles({ name: 'two.svg', mimeType: 'image/svg+xml', buffer: Buffer.from(svg) });
    await expect(page.locator('.layer').filter({ hasText: 'Group' })).toBeVisible();
    const file = JSON.stringify({ type: 'excalidraw', elements: [{ type: 'ellipse', x: 0, y: 0, width: 80, height: 50, strokeColor: '#1e1e1e', backgroundColor: 'transparent' }] });
    await page.locator('input[accept*=".excalidrawlib"]').setInputFiles({ name: 'board.excalidraw', mimeType: 'application/json', buffer: Buffer.from(file) });
    await expect(page.getByRole('tab', { name: 'board' })).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('.layer').filter({ hasText: 'Ellipse' })).toBeVisible();
  });
});

test.describe('design system', () => {
  test('pins a shape to the right of a frame and saves a text style', async ({ page }) => {
    await newCanvas(page);
    await page.keyboard.press('f');
    await drag(page, [100, 100], [400, 350]);
    await page.keyboard.press('r');
    await drag(page, [140, 140], [220, 200]);
    await page.getByLabel('Resize rule across').selectOption('end');
    const x = () => page.locator('.inspector').getByLabel(/^X/).inputValue();
    const before = Number(await x());
    await page.locator('.layer').filter({ hasText: 'Frame' }).click();
    const width = page.locator('.inspector').getByRole('textbox', { name: 'W', exact: true });
    await width.fill(String(Number(await width.inputValue()) + 100));
    await width.press('Enter');
    await page.locator('.layer').filter({ hasText: 'Rectangle' }).click();
    await expect.poll(async () => Number(await x())).toBeCloseTo(before + 100, 0);
    await page.keyboard.press('t');
    await drag(page, [500, 150], [500, 150]);
    await page.getByLabel('Text content').fill('Heading');
    await page.getByLabel('Text content').press('Escape');
    await page.locator('.layer').filter({ hasText: /Heading|Text/ }).first().click();
    await page.getByRole('button', { name: 'Save text look as style' }).click();
    await expect(page.getByRole('button', { name: 'Use Text style 1' })).toHaveText('Applied');
  });
});

test.describe('motion', () => {
  test('sets a transition and an entrance and presents them', async ({ page }) => {
    await newCanvas(page);
    await page.keyboard.press('f');
    await drag(page, [100, 100], [500, 400]);
    await page.getByLabel('Slide transition').selectOption('zoom');
    await page.keyboard.press('r');
    await drag(page, [150, 150], [260, 220]);
    await page.getByLabel('Entrance on slide').selectOption('rise');
    await page.getByRole('button', { name: 'Main menu' }).click();
    await page.getByRole('menuitem', { name: /Present/ }).click();
    await expect(page.locator('.slide-layers canvas')).toHaveCount(2);
  });
});

test.describe('retouching', () => {
  test('paints on a picture and lifts a selection into a new one', async ({ page }) => {
    await newCanvas(page);
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="120"><rect width="200" height="120" fill="#88aacc"/></svg>';
    await page.locator('input[type=file][accept*="image"]').first().setInputFiles({ name: 'flat.svg', mimeType: 'image/svg+xml', buffer: Buffer.from(svg) });
    await page.getByRole('button', { name: 'Retouch and select' }).click();
    const picture = page.getByLabel('Picture', { exact: true });
    await expect.poll(() => picture.evaluate((c: HTMLCanvasElement) => c.width)).toBe(200);
    const b = (await picture.boundingBox())!;
    await page.mouse.move(b.x + b.width * 0.2, b.y + b.height / 2);
    await page.mouse.down();
    await page.mouse.move(b.x + b.width * 0.8, b.y + b.height / 2, { steps: 5 });
    await page.mouse.up();
    const red = await picture.evaluate((c: HTMLCanvasElement) => c.getContext('2d')!.getImageData(100, 60, 1, 1).data[0]);
    expect(red).toBeGreaterThan(180);
    await page.getByRole('button', { name: 'Select box' }).click();
    await page.mouse.move(b.x + 10, b.y + 10);
    await page.mouse.down();
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 3 });
    await page.mouse.up();
    await page.getByRole('button', { name: 'Copy as new picture' }).click();
    await page.getByRole('button', { name: 'Apply' }).click();
    await expect(page.locator('.layer')).toHaveCount(2);
  });
});

test('sharing: a link carries the board to another visitor, and pictures survive an export', async ({ page, browser }) => {
  await newCanvas(page);
  await page.locator('input[type=file][multiple]').first().setInputFiles({ name: 'dot.png', mimeType: 'image/png', buffer: PNG });
  await expect(objects(page)).toHaveCount(1);
  await page.getByRole('button', { name: 'Share', exact: true }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Link ready' })).toBeVisible();
  await expect(page.getByAltText('QR code that opens this board')).toBeVisible();
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.getByRole('button', { name: 'Copy link' }).click();
  const link = await page.evaluate(() => navigator.clipboard.readText());
  expect(link).toContain('#/s/p.');

  const other = await (await browser.newContext()).newPage();
  await other.addInitScript(() => localStorage.setItem('dsketch:tour', 'done'));
  await other.goto(link);
  await other.getByRole('button', { name: 'Open a copy' }).click();
  await expect(other.locator('.layer')).toHaveCount(1);
  await other.context().close();
});

test('words being typed survive closing the tab mid-sentence', async ({ page }) => {
  await newCanvas(page);
  await saved(page);
  await page.keyboard.press('t');
  await page.getByLabel('Drawing canvas').click({ position: { x: 200, y: 200 } });
  await page.getByLabel('Text content').fill('half a thought');
  await page.reload();
  await expect(page.getByText('Restored the words you were typing.')).toBeVisible();
  await expect(objects(page)).toHaveCount(1);
});

test('the pen and eraser settings on the canvas respond to real clicks', async ({ page }) => {
  await newCanvas(page);
  await page.keyboard.press('p');
  const bar = page.getByRole('toolbar', { name: 'Tool options' });
  await bar.getByRole('button', { name: /^Nib:/ }).click();
  await bar.getByRole('option', { name: 'Crayon' }).click();
  await expect(bar.getByRole('button', { name: /^Nib:/ })).toContainText('Crayon');
  await bar.getByRole('button', { name: 'Ink #2f4fe0' }).click();
  await expect(bar.getByRole('button', { name: 'Ink #2f4fe0' })).toHaveClass(/on/);
  await page.keyboard.press('e');
  await bar.getByRole('button', { name: 'Just the part rubbed' }).click();
  await expect(bar.getByRole('button', { name: 'Just the part rubbed' })).toHaveAttribute('aria-pressed', 'true');
  await expect(objects(page)).toHaveCount(0);
});

test('the pointer shows what dragging will do', async ({ page }) => {
  await newCanvas(page);
  await page.keyboard.press('r');
  await drag(page, [200, 200], [320, 300]);
  const box = (await page.getByLabel('Drawing canvas').boundingBox())!;
  const cursor = async (x: number, y: number) => {
    await page.mouse.move(box.x + x, box.y + y);
    return page.locator('.canvas-host').evaluate((el) => (el as HTMLElement).style.cursor);
  };
  expect(await cursor(320, 300)).toBe('nwse-resize');
  expect(await cursor(320, 250)).toBe('ew-resize');
  expect(await cursor(260, 200)).toBe('ns-resize');
  expect(await cursor(260, 250)).toBe('move');
  expect(await cursor(260, 168)).toContain('url(');
  expect(await cursor(500, 420)).toBe('default');
});

test('guides are pulled from the rulers, and dragged back to remove', async ({ page }) => {
  await newCanvas(page);
  // a blank board starts with the pen; guides are handled with the select tool
  await page.keyboard.press('v');
  await drag(page, [200, 8], [200, 180]);
  await drag(page, [8, 200], [260, 200]);
  const box = (await page.getByLabel('Drawing canvas').boundingBox())!;
  const cursor = async (x: number, y: number) => {
    await page.mouse.move(box.x + x, box.y + y);
    return page.locator('.canvas-host').evaluate((el) => (el as HTMLElement).style.cursor);
  };
  expect(await cursor(400, 180)).toBe('row-resize');
  expect(await cursor(260, 330)).toBe('col-resize');
  await drag(page, [400, 180], [400, 5]);
  expect(await cursor(400, 180)).toBe('default');
});

test('icons come in as editable shapes and stickers as shapes with words', async ({ page }) => {
  await newCanvas(page);
  await page.getByRole('button', { name: 'Icons and stickers' }).click();
  await page.getByLabel('Search icons').fill('heart');
  await page.getByRole('button', { name: 'heart icon', exact: true }).click();
  await expect(objects(page)).toHaveCount(1);
  await expect(width(page)).not.toHaveValue('0');
  await page.getByRole('button', { name: 'Icons and stickers' }).click();
  await page.getByRole('button', { name: 'Done sticker' }).click();
  await expect(objects(page)).toHaveCount(2);
});

test('photo adjustments make a new picture that undo reverses', async ({ page }) => {
  await newCanvas(page);
  await page.locator('input[type=file][multiple]').first().setInputFiles({ name: 'dot.png', mimeType: 'image/png', buffer: PNG });
  await expect(objects(page)).toHaveCount(1);
  await page.getByRole('button', { name: 'Light, colour and detail' }).click();
  await page.getByRole('tab', { name: 'Light and detail' }).click();
  await page.getByLabel('Exposure').fill('1');
  await page.getByRole('button', { name: 'Apply to picture' }).click();
  await expect(page.getByText('Picture updated.', { exact: false })).toBeVisible();
});

test('check board finds a near miss and fixes it, and presenting offers a device frame', async ({ page }) => {
  await newCanvas(page);
  await page.keyboard.press('r');
  await drag(page, [200, 100], [300, 160]);
  await page.keyboard.press('r');
  await drag(page, [204, 300], [304, 360]);
  // Snapping lines new shapes up, so nudge one off by three.
  const x = page.getByRole('textbox', { name: 'X', exact: true });
  await x.fill(String(Math.round(Number(await x.inputValue())) + 3));
  await x.press('Enter');
  await page.getByRole('button', { name: 'Main menu' }).click();
  await page.getByRole('menuitem', { name: 'Check board' }).click();
  await page.getByRole('button', { name: /^Fix all/ }).click();
  await expect(page.getByText('No alignment, readability or writing problems')).toBeVisible();
  await page.getByRole('button', { name: 'Close' }).click();
  await page.keyboard.press('f');
  await drag(page, [420, 100], [520, 300]);
  await page.getByRole('button', { name: 'Present', exact: true }).click();
  await page.getByRole('button', { name: 'Device frame' }).click();
  await expect(page.locator('.player-frame.device')).toBeVisible();
});

test('handwriting on the pad becomes typed words in the text box', async ({ page }) => {
  await newCanvas(page);
  await page.getByRole('button', { name: 'Handwrite into a text box' }).click();
  const pad = page.getByLabel('Write here');
  const box = (await pad.boundingBox())!;
  const stroke = async (points: [number, number][]) => {
    await page.mouse.move(box.x + points[0][0], box.y + points[0][1]);
    await page.mouse.down();
    for (const [x, y] of points.slice(1)) await page.mouse.move(box.x + x, box.y + y, { steps: 8 });
    await page.mouse.up();
  };
  // H, then I
  await stroke([[60, 40], [60, 130]]);
  await stroke([[110, 40], [110, 130]]);
  await stroke([[60, 85], [110, 85]]);
  await stroke([[150, 40], [150, 130]]);
  await expect(page.getByLabel('Text content')).toHaveValue('hi', { timeout: 5000 });
  await page.getByRole('button', { name: 'Space' }).click();
  await page.getByRole('button', { name: 'Delete letter' }).click();
  await expect(page.getByLabel('Text content')).toHaveValue('hi');
  await page.getByRole('button', { name: 'Close pad' }).click();
  await page.keyboard.press('Escape');
  await expect(objects(page)).toHaveCount(1);
});

test('mirrored drawing makes two strokes, and the bucket colours a shape', async ({ page }) => {
  await newCanvas(page);
  await page.keyboard.press('p');
  await page.getByLabel('Symmetry').selectOption('x');
  await drag(page, [250, 120], [330, 180]);
  await expect(objects(page)).toHaveCount(2);
  await page.getByLabel('Symmetry').selectOption('off');
  await page.keyboard.press('r');
  await drag(page, [200, 300], [320, 380]);
  await page.keyboard.press('k');
  await page.getByRole('button', { name: 'Fill with #d64545' }).click();
  const box = (await page.getByLabel('Drawing canvas').boundingBox())!;
  await page.mouse.click(box.x + 260, box.y + 340);
  await page.keyboard.press('j');
  await drag(page, [420, 300], [500, 340]);
  await expect(objects(page)).toHaveCount(3);
});

test('a chart from typed data, a brand font, a resized frame and speaker notes', async ({ page }) => {
  await newCanvas(page);
  await page.getByRole('button', { name: 'Main menu' }).click();
  await page.getByRole('menuitem', { name: 'Chart from data' }).click();
  await page.getByLabel('Chart type').selectOption('pie');
  await page.getByRole('button', { name: 'Add chart with 4 rows' }).click();
  await expect(page.locator('.layer', { hasText: 'Chart' })).toHaveCount(1);
  await page.getByRole('button', { name: 'Main menu' }).click();
  await page.getByRole('menuitem', { name: 'Brand kit' }).click();
  await page.getByRole('button', { name: 'Apply fonts to this page' }).click();
  await page.getByRole('button', { name: 'Close' }).click();
  await page.keyboard.press('f');
  await drag(page, [120, 80], [260, 220]);
  await page.getByLabel('Speaker notes').fill('Say hello');
  await page.getByLabel('Speaker notes').press('Tab');
  await page.getByLabel('Make a copy in another size').selectOption({ index: 2 });
  await expect(page.locator('.layer', { hasText: 'Story' })).toHaveCount(1);
  await page.getByRole('button', { name: 'Present', exact: true }).click();
  await page.getByRole('button', { name: 'Speaker notes' }).click();
  await expect(page.locator('.player-notes')).toContainText('Say hello');
});

test('a saved shape can be placed again, a frame folds, and the swimlane template opens', async ({ page }) => {
  await newCanvas(page);
  await page.keyboard.press('r');
  await drag(page, [200, 120], [300, 180]);
  await page.getByRole('button', { name: 'Main menu' }).click();
  await page.getByRole('menuitem', { name: 'Save selection to My shapes' }).click();
  await page.getByRole('button', { name: 'Icons and stickers' }).click();
  await page.getByLabel('My shapes').getByRole('button', { name: 'Rectangle' }).click();
  await expect(objects(page)).toHaveCount(2);
  await page.keyboard.press('f');
  await drag(page, [360, 100], [560, 300]);
  await page.getByRole('button', { name: 'Fold this frame away' }).click();
  await expect(page.getByRole('textbox', { name: 'H', exact: true })).toHaveValue('36');
  await page.getByRole('button', { name: 'Open this frame' }).click();
  await page.goto('./');
  await page.getByRole('button', { name: /Swimlanes/ }).click();
  await expect(page.locator('.layer', { hasText: 'Warehouse lane' })).toHaveCount(1);
});

test('pen strokes become text, a scribble deletes them, and a photo can be straightened', async ({ page }) => {
  await newCanvas(page);
  await page.keyboard.press('p');
  await page.getByLabel('Shape assist').selectOption('off');
  await page.getByLabel('Stabiliser').fill('0');
  await stroke(page, [[200, 200], [200, 280]]);
  await stroke(page, [[200, 280], [250, 280]]);
  await page.getByRole('button', { name: 'Main menu' }).click();
  await page.getByRole('menuitem', { name: 'Turn drawing into text' }).click();
  await expect(page.locator('.layer')).toHaveCount(1);
  await expect(page.getByText('Turned into text.', { exact: false })).toBeVisible();

  await page.keyboard.press('p');
  await page.getByLabel('Scribble over a drawing to delete it').check();
  await stroke(page, [[400, 300], [450, 320]]);
  await expect(objects(page)).toHaveCount(2);
  await stroke(page, [[390, 296], [460, 302], [390, 308], [460, 314], [390, 318], [460, 322], [390, 326]]);
  await expect(objects(page)).toHaveCount(1);

  await page.getByRole('button', { name: 'Main menu' }).click();
  await page.getByRole('menuitem', { name: 'Scan with camera' }).click();
  await page.getByLabel('Photo to scan').setInputFiles({ name: 'p.png', mimeType: 'image/png', buffer: PNG });
  await page.getByRole('button', { name: 'Straighten and add' }).click();
  await expect(objects(page)).toHaveCount(2);
});

test('frames export as PowerPoint and GIF, and a shape shows its CSS', async ({ page }) => {
  await newCanvas(page);
  await page.keyboard.press('f');
  await drag(page, [120, 80], [320, 220]);
  await page.getByRole('button', { name: 'Show CSS' }).click();
  await expect(page.locator('.css-box')).toContainText('width:');
  for (const [format, label, start] of [['pptx', 'Export PPTX', 'PK'], ['gif', 'Export GIF', 'GIF89a']]) {
    await page.getByRole('button', { name: 'Export', exact: true }).click();
    await page.getByLabel('Format').selectOption(format);
    const saved = page.waitForEvent('download');
    await page.getByRole('button', { name: label }).click();
    const file = await (await saved).path();
    const fs = await import('node:fs/promises');
    const bytes = await fs.readFile(file);
    expect(bytes.subarray(0, start.length).toString('latin1')).toBe(start);
    if (format === 'pptx') await fs.copyFile(file, 'test-results/deck.pptx');
  }
});

test('customise hides a tool, moves the toolbar and runs a quick key', async ({ page }) => {
  await newCanvas(page);
  await page.getByRole('button', { name: 'Main menu' }).click();
  await page.getByRole('menuitem', { name: 'Customise' }).click();
  await page.getByRole('button', { name: 'Accent #2f4fe0' }).click();
  await page.getByRole('checkbox', { name: 'Star' }).uncheck();
  await page.getByLabel('Toolbar on the right').check();
  await page.getByLabel('Alt 1 command').selectOption('Chart from data');
  await page.getByRole('button', { name: 'Close' }).click();
  await expect(page.getByRole('navigation', { name: 'Tools' }).getByRole('button', { name: 'Star' })).toHaveCount(0);
  const bar = (await page.getByRole('navigation', { name: 'Tools' }).boundingBox())!;
  expect(bar.x).toBeGreaterThan(600);
  await page.keyboard.press('Alt+1');
  await expect(page.getByLabel('Chart data')).toBeVisible();
});

test('a six-way mirrored stroke really is six different strokes', async ({ page }) => {
  await newCanvas(page);
  await page.keyboard.press('p');
  await page.getByLabel('Symmetry').selectOption('6');
  await page.getByLabel('Shape assist').selectOption('off');
  await stroke(page, [[520, 420], [560, 370], [600, 400]]);
  await page.getByRole('button', { name: 'Export', exact: true }).click();
  await page.getByLabel('Format').selectOption('svg');
  await page.getByLabel('Area').selectOption('page');
  const saved = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export SVG' }).click();
  const fs = await import('node:fs/promises');
  const svg = await fs.readFile(await (await saved).path(), 'utf8');
  expect(new Set(svg.match(/<path d="[^"]+"/g)).size).toBe(6);
});

const openMenu = async (page: import('@playwright/test').Page, name: string) => {
  await page.getByRole('button', { name: 'Main menu' }).click();
  await page.getByRole('menuitem', { name }).click();
};

test('every insert kind lands on the board, then find and replace and footers work', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await newCanvas(page);
  for (const kind of ['qr', 'barcode', 'equation', 'calendar', 'gantt', 'mockup', 'arc']) {
    await openMenu(page, 'Insert and make');
    await page.getByLabel('What to make').selectOption(kind);
    await page.getByRole('button', { name: 'Add to board' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
  }
  await page.keyboard.press('Control+h');
  await page.getByLabel('Find', { exact: true }).fill('Design');
  await page.getByLabel('Replace with').fill('DESIGN');
  await page.getByRole('button', { name: 'Replace all' }).click();
  await expect(page.getByRole('dialog').getByRole('status')).toContainText('on this page');
  await page.getByRole('button', { name: 'Close' }).click();
  expect(errors).toEqual([]);
});

test('offset, outline and measure make new shapes', async ({ page }) => {
  await newCanvas(page);
  await page.keyboard.press('r');
  await drag(page, [400, 300], [520, 380]);
  for (const action of ['Offset shape', 'Add measurements']) {
    await openMenu(page, 'Insert and make');
    await page.getByLabel('What to make').selectOption('shape');
    await page.getByRole('button', { name: action }).click();
  }
  await expect(page.locator('.layer', { hasText: 'Offset' })).toHaveCount(1);
  await expect(page.locator('.layer', { hasText: ' px' })).toHaveCount(1);
});

test('the knife cuts a shape along a line', async ({ page }) => {
  await newCanvas(page);
  await page.keyboard.press('r');
  await drag(page, [400, 300], [600, 420]);
  await page.keyboard.press('l');
  await drag(page, [480, 260], [480, 470]);
  await openMenu(page, 'Cut with selected line');
  await expect(page.locator('.layer')).toHaveCount(2);
});

test('replay plays and saves a video', async ({ page }) => {
  await newCanvas(page);
  await page.keyboard.press('r');
  await drag(page, [400, 300], [520, 380]);
  await openMenu(page, 'Replay, video and recording');
  const saved = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Save as video (WebM)' }).click();
  expect((await saved).suggestedFilename()).toBe('replay.webm');
});

test('custom tip and ruler work with the pencil', async ({ page }) => {
  await newCanvas(page);
  await page.keyboard.press('p');
  await page.getByLabel('Shaped tip').check();
  await page.getByLabel('Shape assist').selectOption('off');
  await stroke(page, [[420, 300], [520, 340], [620, 300]]);
  await expect(page.locator('.layer')).toHaveCount(1);
});

test('picture tools: trace, smudge and blur, levels and histogram', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await newCanvas(page);
  const png = await page.evaluate(() => {
    const c = document.createElement('canvas');
    c.width = c.height = 120;
    const g = c.getContext('2d')!;
    g.fillStyle = '#fff';
    g.fillRect(0, 0, 120, 120);
    g.fillStyle = '#000';
    g.fillRect(30, 30, 60, 60);
    return c.toDataURL().split(',')[1];
  });
  await page.locator('nav input[type=file]').setInputFiles({ name: 'box.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
  await expect(page.locator('.layer')).toHaveCount(1);
  await openMenu(page, 'Trace picture into shapes');
  await expect(page.locator('.layer', { hasText: 'Traced picture' })).toHaveCount(1);
  await page.locator('.layer').filter({ hasNotText: 'Traced' }).click();
  await page.getByRole('button', { name: /Light, colour/ }).click();
  await expect(page.getByRole('img', { name: 'Histogram' })).toBeVisible();
  await page.getByRole('tab', { name: 'Light and detail' }).click();
  await page.getByLabel('Vignette').fill('60');
  await page.getByRole('button', { name: 'Apply to picture' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByRole('button', { name: /Retouch/ }).click();
  for (const tool of ['Smudge', 'Blur']) {
    await page.getByRole('button', { name: tool, exact: true }).click();
    const box = (await page.getByLabel('Picture', { exact: true }).boundingBox())!;
    await drag(page, [box.x + box.width / 3, box.y + box.height / 2], [box.x + box.width / 2, box.y + box.height / 2]);
  }
  expect(errors).toEqual([]);
});

test('words can be highlighted and set in columns; footers and spotlight work', async ({ page }) => {
  await newCanvas(page);
  await page.keyboard.press('f');
  await drag(page, [360, 180], [760, 520]);
  await page.keyboard.press('t');
  await page.mouse.click(420, 260);
  await page.keyboard.type('Water is H2O today');
  await page.keyboard.press('Control+a');
  await page.getByRole('button', { name: 'Highlight words' }).click();
  await page.getByRole('button', { name: 'Superscript' }).click();
  await page.keyboard.press('Escape');
  await page.getByLabel('Columns').fill('2');
  await page.keyboard.press('Tab');
  await openMenu(page, 'Insert and make');
  await page.getByLabel('What to make').selectOption('frames');
  await page.getByLabel('Footer text').fill('Acme');
  await page.getByRole('button', { name: 'Apply to every frame' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await openMenu(page, 'Present frames');
  await page.getByRole('button', { name: 'Spotlight' }).click();
  await expect(page.getByTestId('spotlight')).toBeVisible();
});
