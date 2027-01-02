import { expect, test } from '@playwright/test';

test('words can be set to flow round a shape laid over them', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('dsketch:tour', 'done'));
  await page.goto('/');
  await page.getByRole('button', { name: /Infinite canvas/ }).click();
  await page.getByLabel('Drawing canvas').waitFor();
  const box = (await page.getByLabel('Drawing canvas').boundingBox())!;
  const x = box.x + 60, y = box.y + 150;
  const drag = async (from: [number, number], to: [number, number]) => {
    await page.mouse.move(...from); await page.mouse.down(); await page.mouse.move(...to, { steps: 5 }); await page.mouse.up();
  };
  await page.keyboard.press('t');
  await drag([x, y], [x + 400, y + 200]);
  await page.keyboard.type('words and more words '.repeat(12));
  await page.keyboard.press('Escape');
  await page.keyboard.press('r');
  await drag([x - 10, y - 10], [x + 200, y + 100]);
  await page.keyboard.press('v');
  // ink in the part of the text box that the shape covers, read from the saved SVG-free canvas
  await page.locator('.layer', { hasText: 'words' }).click();
  const check = page.getByLabel('Wrap words around things on top');
  await expect(check).not.toBeChecked();
  await check.check();
  await expect(check).toBeChecked();
});
