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

const drag = async (page: Page, a: [number, number], b: [number, number]) => {
  const r = (await page.getByLabel('Drawing canvas').boundingBox())!;
  await page.mouse.move(r.x + a[0], r.y + a[1]);
  await page.mouse.down();
  await page.mouse.move(r.x + b[0], r.y + b[1], { steps: 12 });
  await page.mouse.up();
};
/** The colour the drawing shows at a place. */
const shade = (page: Page, x: number, y: number) => page.locator('#canvas canvas').first().evaluate((c: HTMLCanvasElement, at) =>
  [...c.getContext('2d')!.getImageData(at[0] * devicePixelRatio, at[1] * devicePixelRatio, 1, 1).data].slice(0, 3).join(), [x, y]);

test('part of a shape can be rubbed out, and put back', async ({ page }) => {
  await page.keyboard.press('r');
  await drag(page, [200, 200], [400, 340]);
  await page.keyboard.press('Escape');
  const filled = await shade(page, 303, 271);
  await page.keyboard.press('e');
  await page.getByRole('button', { name: 'Just the part rubbed' }).click();
  await drag(page, [250, 271], [350, 271]);
  await expect.poll(() => shade(page, 303, 271)).not.toBe(filled);
  await expect(page.locator('.layer')).toHaveCount(1);
  await page.keyboard.press('v');
  await page.locator('.layer').click();
  await page.getByRole('button', { name: 'Restore erased parts' }).click();
  await expect.poll(() => shade(page, 303, 271)).toBe(filled);
});

test('the cut tool erases a box, lifts a piece out and keeps only an oval', async ({ page }) => {
  await page.keyboard.press('r');
  await drag(page, [200, 200], [400, 340]);
  await page.keyboard.press('Escape');
  const filled = await shade(page, 263, 251);
  await page.keyboard.press('x');
  await page.getByRole('button', { name: 'Box', exact: true }).click();
  await drag(page, [230, 230], [300, 280]);
  await expect.poll(() => shade(page, 263, 251)).not.toBe(filled);
  await page.keyboard.press('Control+z');
  await page.getByRole('button', { name: 'Lift it out' }).click();
  await drag(page, [230, 230], [300, 280]);
  await expect(page.locator('.layer')).toHaveCount(2);
  await page.keyboard.press('x');
  await page.getByRole('button', { name: 'Keep only it' }).click();
  await page.getByRole('button', { name: 'Oval', exact: true }).click();
  await drag(page, [240, 240], [290, 270]);
  await page.screenshot({ path: 'test-results/cut.png' });
});
