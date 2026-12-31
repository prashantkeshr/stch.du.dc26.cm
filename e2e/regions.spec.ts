import { expect, test } from '@playwright/test';

test('joined lines take a different colour in each area', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('dsketch:tour', 'done'));
  await page.goto('/');
  await page.getByRole('button', { name: /Infinite canvas/ }).click();
  const canvas = page.getByLabel('Drawing canvas');
  const box = (await canvas.boundingBox())!;
  const x = box.x + box.width / 2 - 100, y = box.y + box.height / 2 - 50;
  for (const [x1, y1, x2, y2] of [[0, 0, 200, 0], [200, 0, 200, 100], [200, 100, 0, 100], [0, 100, 0, 0], [100, 0, 100, 100]]) {
    await page.keyboard.press('l');
    await page.mouse.move(x + x1, y + y1);
    await page.mouse.down();
    await page.mouse.move(x + x2, y + y2, { steps: 4 });
    await page.mouse.up();
  }
  await page.keyboard.press('Control+a');
  await page.getByRole('button', { name: 'Main menu' }).click();
  await page.getByRole('menuitem', { name: 'Join into a network' }).click();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Fill bucket', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Fill bucket', exact: true })).toHaveAttribute('aria-pressed', 'true');
  const pixel = (dx: number) => page.locator('.stage canvas').first().evaluate((c, at) => {
    const el = c as HTMLCanvasElement, r = el.getBoundingClientRect(), k = el.width / r.width;
    return [...el.getContext('2d')!.getImageData((at[0] - r.left) * k, (at[1] - r.top) * k, 1, 1).data].slice(0, 3).join();
  }, [x + dx, y + 50]);
  const empty = await pixel(150);
  await page.mouse.click(x + 50, y + 50);
  await page.mouse.move(box.x + 5, box.y + box.height - 5);
  await expect.poll(() => pixel(50)).not.toBe(empty);
  expect(await pixel(150)).toBe(empty);
  await page.screenshot({ path: 'test-results/regions.png' });
});
