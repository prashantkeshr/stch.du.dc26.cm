import { expect, test, type Page } from '@playwright/test';

async function open(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: /Infinite canvas/ }).click();
  const stage = page.locator('.stage canvas').first();
  await expect(stage).toBeVisible();
  const box = (await stage.boundingBox())!;
  const cx = box.x + box.width / 2, cy = box.y + box.height / 2;
  // grid dots make plain background vary, so ink is recognised by its red
  const red = (dx: number, dy = 0) => stage.evaluate((c, at) => {
    const el = c as HTMLCanvasElement, r = el.getBoundingClientRect(), k = el.width / r.width;
    const [red, green] = el.getContext('2d')!.getImageData((at[0] - r.left) * k, (at[1] - r.top) * k, 1, 1).data;
    return red > 150 && green < 170;
  }, [cx + dx, cy + dy]);
  const drag = async (x1: number, y1: number, x2: number, y2: number) => {
    await page.mouse.move(cx + x1, cy + y1);
    await page.mouse.down();
    await page.mouse.move(cx + x2, cy + y2, { steps: 12 });
    await page.mouse.up();
    await page.mouse.move(box.x + 5, box.y + box.height - 5);
  };
  await page.getByRole('button', { name: 'Paint layer', exact: true }).click();
  const options = page.getByRole('toolbar', { name: 'Tool options' });
  await options.getByRole('button', { name: /^Paint #/ }).nth(6).click();
  return { red, drag, options };
}

test('smudge and blend take a picture tip', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('dsketch:ui', '{"steady":true}'));
  await page.addInitScript(() => {
    localStorage.setItem('dsketch:tour', 'done');
    // a tip that paints only a narrow upright band
    const a = Array.from({ length: 441 }, (_, i) => (Math.abs((i % 21) - 10) <= 2 ? 255 : 0));
    localStorage.setItem('dsketch:tips', JSON.stringify([{ name: 'Band', w: 21, h: 21, a: btoa(String.fromCharCode(...a)) }]));
  });
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const { red, drag, options } = await open(page);
  await options.getByRole('slider', { name: 'Size' }).fill('80');
  await drag(-100, 0, 100, 0);
  await expect.poll(() => red(0)).toBe(true);
  expect(await red(30, 55)).toBe(false);

  await options.getByRole('button', { name: 'Smudge' }).click();
  await options.getByRole('combobox', { name: 'Paint brush' }).selectOption('tip:Band');
  await drag(0, 20, 0, 75);
  await expect.poll(() => red(0, 55)).toBe(true);
  // a round tip of this size would have dragged paint here as well
  expect(await red(30, 55)).toBe(false);

  await options.getByRole('button', { name: 'Blend' }).click();
  await expect(options.getByRole('combobox', { name: 'Paint brush' })).toHaveValue('tip:Band');
  await drag(-60, 40, 60, 40);
  expect(errors).toEqual([]);
});

test('a cropped paint layer grows when painted past its edge', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('dsketch:tour', 'done'));
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const { red, drag } = await open(page);
  await drag(-100, 0, -20, 0);
  await expect.poll(() => red(-60)).toBe(true);
  const trim = page.getByRole('spinbutton', { name: 'Right' }).or(page.getByRole('textbox', { name: 'Right' }));
  await trim.fill('50');
  await trim.press('Enter');
  await expect(page.getByRole('button', { name: 'Reset crop' })).toBeVisible();

  await drag(-60, 60, 150, 60);
  await expect.poll(() => red(120, 60)).toBe(true);
  // what showed before has not moved, and there is still one layer
  expect(await red(-60)).toBe(true);
  await expect(page.getByRole('button', { name: 'Paint 2', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Reset crop' })).toHaveCount(0);

  await page.keyboard.press('Control+z');
  await expect.poll(() => red(120, 60)).toBe(false);
  await expect(page.getByRole('button', { name: 'Reset crop' })).toBeVisible();
  expect(errors).toEqual([]);
});
