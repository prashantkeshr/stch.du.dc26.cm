import { expect, test } from '@playwright/test';

test('watercolour, oil and grainy brushes paint, and the brush settings save', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('dsketch:tour', 'done'));
  await page.addInitScript(() => localStorage.setItem('dsketch:ui', '{"steady":true}'));
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await page.getByRole('button', { name: /Infinite canvas/ }).click();
  const stage = page.locator('.stage canvas').first();
  await expect(stage).toBeVisible();
  const box = (await stage.boundingBox())!;
  const cx = box.x + box.width / 2, cy = box.y + box.height / 2;
  const red = (dy: number) => stage.evaluate((c, at) => {
    const el = c as HTMLCanvasElement, r = el.getBoundingClientRect(), k = el.width / r.width;
    const data = el.getContext('2d')!.getImageData((at[0] - 60 - r.left) * k, (at[1] - 14 - r.top) * k, 120 * k, 28 * k).data;
    let n = 0;
    for (let i = 0; i < data.length; i += 4) if (data[i] - data[i + 1] > 30) n++;
    return n;
  }, [cx, cy + dy]);
  const drag = async (y: number) => {
    await page.mouse.move(cx - 120, cy + y);
    await page.mouse.down();
    await page.mouse.move(cx + 120, cy + y, { steps: 20 });
    await page.mouse.up();
    await page.mouse.move(box.x + 5, box.y + box.height - 5);
  };
  await page.getByRole('button', { name: 'Paint layer', exact: true }).click();
  const options = page.getByRole('toolbar', { name: 'Tool options' });
  await options.getByRole('button', { name: /^Paint #/ }).nth(6).click();
  const medium = options.getByRole('combobox', { name: 'Paint medium' });
  let y = -120;
  for (const kind of ['watercolor', 'oil', 'pencil', 'charcoal', 'plain']) {
    await medium.selectOption(kind);
    await drag(y);
    await expect.poll(() => red(y), { message: kind }).toBeGreaterThan(100);
    y += 55;
  }
  await medium.selectOption('pixel');
  await drag(y);
  await expect.poll(() => red(y), { message: 'pixel' }).toBeGreaterThan(100);
  await medium.selectOption('plain');
  await page.screenshot({ path: 'test-results/media.png' });

  await options.getByRole('button', { name: 'Brush settings' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('slider', { name: 'Scatter' }).fill('40');
  await dialog.getByRole('slider', { name: 'Colour variation' }).fill('60');
  await dialog.getByRole('textbox', { name: 'Brush name' }).fill('Speckle');
  await dialog.getByRole('button', { name: 'Save brush' }).click();
  await dialog.getByRole('button', { name: 'Reset settings' }).click();
  await expect(dialog.getByRole('slider', { name: 'Scatter' })).toHaveValue('0');
  await dialog.getByRole('button', { name: 'Speckle' }).click();
  await expect(dialog.getByRole('slider', { name: 'Scatter' })).toHaveValue('40');
  await dialog.screenshot({ path: 'test-results/brush-settings.png' });
  expect(errors).toEqual([]);
});
