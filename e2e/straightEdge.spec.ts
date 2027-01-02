import { expect, test, type Page } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('dsketch:tour', 'done'));
  await page.addInitScript(() => localStorage.setItem('dsketch:ui', '{"steady":true}'));
});

const drag = async (page: Page, from: [number, number], to: [number, number]) => {
  await page.mouse.move(...from);
  await page.mouse.down();
  await page.mouse.move(...to, { steps: 8 });
  await page.mouse.up();
};

test('a straight edge comes out from the drawing aids, is moved with the pen and guides strokes', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /Infinite canvas/ }).click();
  await page.getByLabel('Drawing canvas').waitFor();
  await page.keyboard.press('p');
  const panel = page.getByRole('toolbar', { name: 'Tool options' });
  await panel.getByLabel('Drawing aids').click();
  await panel.getByRole('button', { name: 'Straight edge' }).click();
  await panel.getByLabel('Drawing aids').click();
  const ruler = page.locator('.layer', { hasText: 'Ruler' });
  await expect(ruler).toHaveCount(1);
  const strokes = page.locator('.layer', { hasText: 'Stroke' });

  const box = (await page.locator('.stage canvas').first().boundingBox())!;
  const cx = Math.round(box.x + box.width / 2), cy = Math.round(box.y + box.height / 2);
  // dragging the body moves it and draws nothing
  await drag(page, [cx, cy + 8], [cx, cy + 108]);
  await expect(strokes).toHaveCount(0);
  await expect(page.getByRole('toolbar', { name: 'Tool options' })).toBeVisible();

  // a wobbly line just above the edge comes out straight
  await page.mouse.move(cx - 100, cy + 68);
  await page.mouse.down();
  for (let i = 1; i <= 10; i++) await page.mouse.move(cx - 100 + i * 20, cy + 68 + (i % 2 ? -5 : 5));
  await page.mouse.up();
  await expect(strokes).toHaveCount(1);
  await page.keyboard.press('v');
  await strokes.click();
  expect(Number(await page.getByRole('spinbutton', { name: 'H', exact: true }).or(page.getByRole('textbox', { name: 'H', exact: true })).inputValue())).toBeLessThanOrEqual(1);

  await page.keyboard.press('p');
  await panel.getByLabel('Drawing aids').click();
  await panel.getByRole('button', { name: 'Turn edge right' }).click();
  await panel.getByRole('button', { name: 'Straight edge' }).click();
  await expect(ruler).toHaveCount(0);
});
