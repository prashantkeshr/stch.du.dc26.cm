import { expect, test } from '@playwright/test';

test('paint on the canvas: brush, erase, smudge, blend, undo and reopen', async ({ page }) => {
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
  expect(await pixel(80)).toBe(kept);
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
