import { expect, test, type Page } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('dsketch:tour', 'done'));
});

const open = async (page: Page) => {
  await page.goto('/');
  await page.getByRole('button', { name: /Infinite canvas/ }).click();
  await page.getByLabel('Drawing canvas').waitFor();
};
const stroke = async (page: Page) => {
  const box = (await page.locator('.stage canvas').first().boundingBox())!;
  const x = box.x + box.width / 2, y = box.y + box.height * 0.6;
  await page.mouse.move(x - 30, y);
  await page.mouse.down();
  await page.mouse.move(x + 30, y, { steps: 5 });
  await page.mouse.up();
};

for (const [name, width, height] of [['a laptop', 1280, 800], ['a phone', 390, 844]] as const)
  test(`on ${name} the tool panel folds into a round icon while drawing, and opens again`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await open(page);
    const panel = page.getByRole('toolbar', { name: 'Tool options' });
    const round = page.getByRole('button', { name: 'Show pencil options' });
    await expect(panel).toBeVisible();
    await expect(round).toHaveCount(0);

    await stroke(page);
    await expect(panel).toHaveCount(0);
    await expect(round).toBeInViewport({ ratio: 1 });
    const size = (await round.boundingBox())!;
    expect(Math.round(size.width)).toBe(Math.round(size.height));
    const board = (await page.locator('.stage canvas').first().boundingBox())!;
    expect(size.x - board.x).toBeLessThan(board.width / 4);

    await round.click();
    await expect(panel).toBeVisible();
    await stroke(page);
    await expect(panel).toHaveCount(0);
    // the tool's own key opens it too
    await page.keyboard.press('p');
    await expect(panel).toBeVisible();

    // another tool arrives with its panel open, and folds to its own icon
    await stroke(page);
    await page.keyboard.press('e');
    await expect(panel).toBeVisible();
    await stroke(page);
    await expect(page.getByRole('button', { name: 'Show eraser options' })).toBeVisible();
  });

test('the panel stays open for someone who keeps panels steady', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('dsketch:ui', JSON.stringify({ steady: true, mode: 'all' })));
  await open(page);
  await stroke(page);
  await expect(page.getByRole('toolbar', { name: 'Tool options' })).toBeVisible();
});

test('the cut tool keeps its panel, which holds what to do with the area just drawn', async ({ page }) => {
  await open(page);
  await page.keyboard.press('x');
  await stroke(page);
  await expect(page.getByRole('toolbar', { name: 'Tool options' })).toBeVisible();
});
