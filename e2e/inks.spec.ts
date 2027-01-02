import { expect, test } from '@playwright/test';

test('a new whiteboard has the pen in hand, and it can write in rainbow', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('dsketch:ui', '{"steady":true}'));
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await page.getByRole('button', { name: /Infinite canvas/ }).click();
  await expect(page.getByLabel('Drawing canvas')).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Tools' }).getByRole('button', { name: 'Pencil', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('region', { name: 'Tips' }).getByRole('button', { name: 'Skip' }).click();

  const options = page.getByRole('toolbar', { name: 'Tool options' });
  await options.getByLabel('Rainbow and gradient inks').click();
  await options.getByRole('button', { name: 'Rainbow', exact: true }).click();
  await options.getByLabel('Rainbow and gradient inks').click();

  const stage = page.locator('.stage canvas').first();
  const box = (await stage.boundingBox())!;
  const y = box.y + box.height / 2;
  await page.mouse.move(box.x + 100, y);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width - 100, y, { steps: 40 });
  await page.mouse.up();
  await page.mouse.move(box.x + 5, box.y + box.height - 5);
  // how many clearly different hues show along the line
  const hues = () => stage.evaluate((c) => {
    const el = c as HTMLCanvasElement, data = el.getContext('2d')!.getImageData(0, Math.floor(el.height / 2) - 3, el.width, 7).data;
    const found = new Set<number>();
    for (let i = 0; i < data.length; i += 4) {
      const [r, g, b] = [data[i], data[i + 1], data[i + 2]], max = Math.max(r, g, b), d = max - Math.min(r, g, b);
      if (d < 90) continue;
      const h = max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
      found.add(Math.floor(h));
    }
    return found.size;
  });
  await expect.poll(hues).toBeGreaterThanOrEqual(4);
  await page.screenshot({ path: 'test-results/ink-rainbow.png' });

  // a plain colour goes back to plain ink
  await options.getByRole('button', { name: /^Ink #/ }).nth(2).click();
  await page.mouse.move(box.x + 100, y + 80);
  await page.mouse.down();
  await page.mouse.move(box.x + 400, y + 80, { steps: 10 });
  await page.mouse.up();
  expect(errors).toEqual([]);
});

test.describe('phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  test('gradient inks, drawing aids and nibs are all reachable', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('dsketch:tour', 'done'));
    await page.goto('/');
    await page.getByRole('button', { name: /Infinite canvas/ }).click();
    const options = page.getByRole('toolbar', { name: 'Tool options' });
    await options.getByLabel('Rainbow and gradient inks').click();
    // the first and last choices can both be tapped
    await options.getByRole('button', { name: 'Rainbow', exact: true }).click({ timeout: 5000 });
    await options.getByRole('button', { name: 'Silver', exact: true }).click({ timeout: 5000 });
    await options.getByRole('button', { name: 'Use mix' }).click({ timeout: 5000 });
    await options.getByLabel('Rainbow and gradient inks').click();
    await options.getByLabel('Drawing aids').click();
    await options.getByRole('button', { name: 'Stay inside shape' }).click({ timeout: 5000 });
    await options.getByRole('button', { name: 'Stay inside shape' }).click({ timeout: 5000 });
    await options.getByLabel('Drawing aids').click();
    await options.getByRole('button', { name: /^Nib:/ }).click();
    await page.getByRole('option', { name: 'Glitter', exact: true }).click({ timeout: 5000 });
  });
});
