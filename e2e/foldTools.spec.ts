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

/** How far the round icon stands from each side of the board. */
const sides = async (page: Page) => {
  const board = (await page.locator('.stage canvas').first().boundingBox())!;
  const icon = (await page.getByRole('button', { name: 'Show pencil options' }).boundingBox())!;
  return { left: icon.x - board.x, right: board.x + board.width - (icon.x + icon.width), y: icon.y, cx: icon.x + icon.width / 2, cy: icon.y + icon.height / 2, board };
};

for (const [name, width, height] of [['a laptop', 1280, 800], ['a phone', 390, 844]] as const)
  test(`on ${name} the round icon rests at a side edge, can be dragged to the other, and stays where it was put`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await open(page);
    await page.keyboard.press('p');
    await stroke(page);
    const first = await sides(page);
    expect(first.left).toBeLessThanOrEqual(8);

    // dropped well short of the far side, it still goes to that edge, at the height it was left
    await page.mouse.move(first.cx, first.cy);
    await page.mouse.down();
    await page.mouse.move(first.board.x + first.board.width * 0.7, first.cy + 120, { steps: 8 });
    await page.mouse.up();
    await expect.poll(async () => (await sides(page)).right).toBeLessThanOrEqual(8);
    const moved = await sides(page);
    expect(Math.abs(moved.y - (first.y + 120))).toBeLessThan(12);
    // dragging is not a press
    await expect(page.getByRole('toolbar', { name: 'Tool options' })).toHaveCount(0);

    await page.reload();
    await page.getByLabel('Drawing canvas').waitFor();
    await page.keyboard.press('p');
    await stroke(page);
    const again = await sides(page);
    expect(again.right).toBeLessThanOrEqual(8);
    expect(Math.abs(again.y - moved.y)).toBeLessThan(12);

    // dragged past the corner it stays on the board
    await page.mouse.move(again.cx, again.cy);
    await page.mouse.down();
    await page.mouse.move(-50, height + 200, { steps: 8 });
    await page.mouse.up();
    await expect(page.getByRole('button', { name: 'Show pencil options' })).toBeInViewport({ ratio: 1 });
    expect((await sides(page)).left).toBeLessThanOrEqual(8);

    await page.getByRole('button', { name: 'Show pencil options' }).click();
    await expect(page.getByRole('toolbar', { name: 'Tool options' })).toBeVisible();
  });

test.describe('by finger', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  test('the round icon follows a finger to the other side', async ({ page }) => {
    await open(page);
    await page.keyboard.press('p');
    await stroke(page);
    const from = await sides(page);
    const cdp = await page.context().newCDPSession(page);
    const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', points: { x: number; y: number }[]) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points });
    await send('touchStart', [{ x: from.cx, y: from.cy }]);
    for (let i = 1; i <= 8; i++) await send('touchMove', [{ x: from.cx + i * 36, y: from.cy - i * 10 }]);
    await send('touchEnd', []);
    await expect.poll(async () => (await sides(page)).right).toBeLessThanOrEqual(8);
    expect((await sides(page)).y).toBeLessThan(from.y - 60);
  });
});
