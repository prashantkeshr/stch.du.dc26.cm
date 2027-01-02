import { expect, test, type Page } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('dsketch:tour', 'done'));
  await page.addInitScript(() => localStorage.setItem('dsketch:ui', '{"steady":true}'));
});

const open = async (page: Page) => {
  await page.goto('/');
  await page.getByRole('button', { name: /Infinite canvas/ }).click();
  await page.getByLabel('Drawing canvas').waitFor();
};
/** Where the dark ink sits on the board, how wide it is, and whether the page itself has been zoomed. */
const look = (page: Page) => page.evaluate(() => {
  const c = document.querySelector<HTMLCanvasElement>('.stage canvas')!;
  const d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data;
  let n = 0, sx = 0, sy = 0, x0 = 1e9, x1 = -1;
  for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) {
    const i = (y * c.width + x) * 4;
    if (d[i] < 60 && d[i + 1] < 60 && d[i + 2] < 70 && d[i + 3] > 200) { n++; sx += x; sy += y; x0 = Math.min(x0, x); x1 = Math.max(x1, x); }
  }
  return { x: Math.round(sx / n), y: Math.round(sy / n), width: x1 - x0, page: visualViewport!.scale };
});

test.describe('fingers', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  type At = [number, number];
  const start = async (page: Page) => {
    await open(page);
    const cdp = await page.context().newCDPSession(page);
    const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', points: At[]) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y], id) => ({ x, y, id })) });
    const draw = async () => {
      await send('touchStart', [[165, 450]]);
      for (let i = 1; i <= 6; i++) await send('touchMove', [[165 + i * 10, 450]]);
      await send('touchEnd', []);
      await page.waitForTimeout(500);
    };
    /** Two fingers, one landing after the other, each moving to its end point. */
    const two = async (from: [At, At], to: [At, At]) => {
      await send('touchStart', [from[0]]);
      await send('touchStart', from);
      for (let i = 1; i <= 8; i++) {
        await send('touchMove', from.map(([x, y], k) => [x + ((to[k][0] - x) * i) / 8, y + ((to[k][1] - y) * i) / 8] as At));
        await page.waitForTimeout(30);
      }
      await send('touchEnd', []);
      await page.waitForTimeout(300);
    };
    await draw();
    const panel = (await page.getByRole('toolbar', { name: 'Tool options' }).boundingBox())!;
    return { two, draw, onPanel: panel.y + panel.height - 12, before: await look(page) };
  };

  test('two fingers move and zoom the board', async ({ page }) => {
    const { two, before } = await start(page);
    await two([[120, 520], [270, 520]], [[180, 580], [330, 580]]);
    const moved = await look(page);
    expect([moved.x - before.x, moved.y - before.y].map((v) => Math.round(v / 10))).toEqual([6, 6]);
    await two([[165, 520], [225, 520]], [[135, 520], [255, 520]]);
    expect((await look(page)).width).toBeGreaterThan(moved.width * 1.6);
  });

  test('it still works when one finger lands on the brush panel, in either order', async ({ page }) => {
    const { two, before, onPanel } = await start(page);
    await two([[150, onPanel], [250, 520]], [[100, onPanel - 30], [300, 600]]);
    const zoomed = await look(page);
    expect(zoomed.width).toBeGreaterThan(before.width * 1.2);
    // low down, clear of the shape suggestion that a straight stroke brings up
    await two([[260, 660], [100, onPanel]], [[260, 730], [100, onPanel + 70]]);
    expect((await look(page)).y).toBeGreaterThan(zoomed.y + 40);
  });

  test('pinching on a panel never zooms the page, and drawing carries on after', async ({ page }) => {
    const { two, draw, before } = await start(page);
    const panel = (await page.getByRole('toolbar', { name: 'Tool options' }).boundingBox())!;
    await two([[160, panel.y + 60], [230, panel.y + 60]], [[80, panel.y + 60], [320, panel.y + 60]]);
    await two([[150, 22], [230, 22]], [[70, 22], [330, 22]]);
    expect((await look(page)).page).toBe(1);
    await draw();
    expect((await look(page)).width).toBeGreaterThanOrEqual(before.width);
  });
});

test('a trackpad over the brush panel still moves and zooms the board', async ({ page }) => {
  await open(page);
  const box = (await page.locator('.stage canvas').first().boundingBox())!;
  const x = box.x + box.width / 2, y = box.y + box.height / 2;
  await page.mouse.move(x - 30, y);
  await page.mouse.down();
  await page.mouse.move(x + 30, y, { steps: 6 });
  await page.mouse.up();
  await page.waitForTimeout(500);
  const before = await look(page);
  const panel = (await page.getByRole('toolbar', { name: 'Tool options' }).boundingBox())!;
  await page.mouse.move(panel.x + 6, panel.y + 6);
  await page.mouse.wheel(0, -80);
  await page.waitForTimeout(300);
  const moved = await look(page);
  expect(moved.y - before.y).toBeGreaterThan(60);
  await page.keyboard.down('Control');
  await page.mouse.wheel(0, -60);
  await page.keyboard.up('Control');
  await page.waitForTimeout(300);
  expect((await look(page)).width).toBeGreaterThan(moved.width * 1.2);
});
