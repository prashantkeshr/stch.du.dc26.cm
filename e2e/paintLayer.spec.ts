import { expect, test } from '@playwright/test';

test('paint on the canvas: brush, erase, smudge, blend, undo and reopen', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('dsketch:ui', '{"steady":true}'));
  await page.addInitScript(() => localStorage.setItem('dsketch:tour', 'done'));
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await page.getByRole('button', { name: /Infinite canvas/ }).click();
  const stage = page.locator('.stage canvas').first();
  await expect(stage).toBeVisible();
  const box = (await stage.boundingBox())!;
  const cx = box.x + box.width / 2, cy = box.y + box.height / 2;
  const pixel = (dx: number, dy = 0) => stage.evaluate((c, at) => {
    const el = c as HTMLCanvasElement, r = el.getBoundingClientRect(), k = el.width / r.width;
    return [...el.getContext('2d')!.getImageData((at[0] - r.left) * k, (at[1] - r.top) * k, 1, 1).data].slice(0, 3).join();
  }, [cx + dx, cy + dy]);
  const drag = async (x1: number, y1: number, x2: number, y2: number) => {
    await page.mouse.move(cx + x1, cy + y1);
    await page.mouse.down();
    await page.mouse.move(cx + x2, cy + y2, { steps: 12 });
    await page.mouse.up();
    await page.mouse.move(box.x + 5, box.y + box.height - 5);
  };
  const paper = await pixel(0);

  await page.getByRole('button', { name: 'Paint layer', exact: true }).click();
  const options = page.getByRole('toolbar', { name: 'Tool options' });
  await options.getByRole('button', { name: /^Paint #/ }).nth(6).click();
  await drag(-120, 0, 120, 0);
  await expect.poll(() => pixel(0)).not.toBe(paper);
  const ink = await pixel(0);
  await page.screenshot({ path: 'test-results/paint-1.png' });

  await options.getByRole('button', { name: 'Smudge' }).click();
  await drag(0, 0, 0, 60);
  await expect.poll(() => pixel(0, 30)).not.toBe(paper);

  await options.getByRole('button', { name: 'Blend' }).click();
  await drag(-100, 12, 100, 12);

  await options.getByRole('button', { name: 'Erase' }).click();
  const kept = await pixel(80);
  await drag(-80, -40, -80, 40);
  await expect.poll(() => pixel(-80)).toBe(paper);
  // redrawing may move a channel by a step or two
  expect(Math.abs(Number((await pixel(80)).split(',')[0]) - Number(kept.split(',')[0]))).toBeLessThan(5);
  await page.screenshot({ path: 'test-results/paint-2.png' });

  await page.keyboard.press('Control+z');
  await expect.poll(() => pixel(-80)).not.toBe(paper);

  await page.waitForTimeout(1500);
  await page.reload();
  // saving and decoding the picture may move a channel by a step or two
  await expect.poll(async () => Math.abs(Number((await pixel(80)).split(',')[0]) - Number(kept.split(',')[0])), { timeout: 10_000 }).toBeLessThan(5);
  // Each stroke stored a picture; leaving the drawing clears the ones nothing points at.
  const stored = () => page.evaluate(() => new Promise<number>((done) => {
    const open = indexedDB.open('dhurta-sketch');
    open.onsuccess = () => { const req = open.result.transaction('assets').objectStore('assets').count(); req.onsuccess = () => { open.result.close(); done(req.result); }; };
  }));
  expect(await stored()).toBeGreaterThan(1);
  await page.goto('/#/');
  await page.reload();
  await expect.poll(stored, { timeout: 10_000 }).toBe(1);
  expect(errors).toEqual([]);
});

test('paint layers grow, take the pencil brushes, lock, hide, merge and answer the keyboard', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('dsketch:ui', '{"steady":true}'));
  await page.addInitScript(() => localStorage.setItem('dsketch:tour', 'done'));
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await page.getByRole('button', { name: /Infinite canvas/ }).click();
  const stage = page.locator('.stage canvas').first();
  await expect(stage).toBeVisible();
  const box = (await stage.boundingBox())!;
  const cx = box.x + box.width / 2, cy = box.y + box.height / 2;
  const pixel = (dx: number, dy = 0) => stage.evaluate((c, at) => {
    const el = c as HTMLCanvasElement, r = el.getBoundingClientRect(), k = el.width / r.width;
    return [...el.getContext('2d')!.getImageData((at[0] - r.left) * k, (at[1] - r.top) * k, 1, 1).data].slice(0, 3).join();
  }, [cx + dx, cy + dy]);
  // grid dots make plain background vary, so ink is recognised by its red
  const red = async (dx: number, dy = 0) => { const [r, g] = (await pixel(dx, dy)).split(',').map(Number); return r > 150 && g < 150; };
  const drag = async (x1: number, y1: number, x2: number, y2: number) => {
    await page.mouse.move(cx + x1, cy + y1);
    await page.mouse.down();
    await page.mouse.move(cx + x2, cy + y2, { steps: 12 });
    await page.mouse.up();
    await page.mouse.move(box.x + 5, box.y + box.height - 5);
  };
  await page.getByRole('button', { name: 'Paint layer', exact: true }).click();
  const options = page.getByRole('toolbar', { name: 'Tool options' });
  const size = options.getByRole('slider', { name: 'Size' });
  await page.keyboard.press(']');
  expect(Number(await size.inputValue())).toBeGreaterThan(24);
  await page.keyboard.press('5');
  await expect(options.getByRole('slider', { name: 'Strength' })).toHaveValue('50');
  await page.keyboard.press('0');

  await options.getByRole('button', { name: /^Paint #/ }).nth(6).click();
  await drag(-100, 0, 0, 0);
  // zoom out, so there is board outside the layer, and paint past its edge
  await page.getByRole('button', { name: 'Zoom out' }).click();
  await page.getByRole('button', { name: 'Zoom out' }).click();
  const width = page.getByRole('spinbutton', { name: 'W', exact: true }).or(page.getByRole('textbox', { name: 'W', exact: true }));
  const before = Number(await width.inputValue());
  await drag(0, 60, box.width / 2 - 20, 60);
  await expect.poll(async () => Number(await width.inputValue())).toBeGreaterThan(before);
  await expect(page.getByRole('button', { name: 'Paint 2', exact: true })).toHaveCount(0);
  await expect.poll(() => red(box.width / 2 - 40, 60)).toBe(true);

  // a pencil brush
  await options.getByRole('combobox', { name: 'Paint brush' }).selectOption('marker');
  await drag(-80, 120, 80, 120);
  await expect.poll(() => red(0, 120)).toBe(true);

  // locked: paint only lands on what is already there
  await options.getByRole('checkbox', { name: /Lock transparent/ }).check();
  await drag(-40, -60, -40, 20);
  await page.waitForTimeout(100);
  expect(await red(-40, -50)).toBe(false);
  await options.getByRole('checkbox', { name: /Lock transparent/ }).uncheck();

  // pick a colour from the canvas
  await options.getByRole('button', { name: /^Paint #/ }).nth(2).click();
  const chosen = options.getByLabel('Any paint colour');
  const blue = await chosen.inputValue();
  await page.keyboard.down('Alt');
  await page.mouse.click(cx - 25, cy);
  await page.keyboard.up('Alt');
  await expect(chosen).not.toHaveValue(blue);
  expect(await chosen.inputValue()).toMatch(/^#[cd]/);

  // hide a part and bring it back
  await options.getByRole('combobox', { name: 'Paint brush' }).selectOption('round');
  await expect.poll(() => red(-25)).toBe(true);
  // a strip across the stroke, to see that showing again leaves no seam
  const strip = async () => { const out: number[] = []; for (let dx = -45; dx <= -5; dx += 2) out.push(Number((await pixel(dx)).split(',')[1])); return out; };
  const whole = await strip();
  await options.getByRole('button', { name: 'Hide', exact: true }).click();
  await drag(-25, -30, -25, 30);
  await expect.poll(() => red(-25)).toBe(false);
  await options.getByRole('button', { name: 'Show again' }).click();
  await drag(-25, -30, -25, 30);
  await expect.poll(async () => Math.max(...(await strip()).map((g, i) => Math.abs(g - whole[i])))).toBeLessThan(8);

  // a second layer, merged into the first
  await options.getByRole('button', { name: 'Brush', exact: true }).click();
  await options.getByRole('button', { name: 'New layer' }).click();
  await drag(-60, -100, 60, -100);
  await expect(page.getByRole('button', { name: 'Paint 2', exact: true })).toBeVisible();
  await options.getByRole('button', { name: 'Merge down' }).click();
  await expect(page.getByRole('button', { name: 'Paint 2', exact: true })).toHaveCount(0);
  await expect.poll(() => red(0, -100)).toBe(true);
  await expect.poll(() => red(-25)).toBe(true);
  await page.screenshot({ path: 'test-results/paint-3.png' });
  expect(errors).toEqual([]);
});
