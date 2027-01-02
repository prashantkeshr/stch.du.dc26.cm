import { expect, test } from '@playwright/test';

test('flip view still paints where the pointer is, and the mannequin can be dragged', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('dsketch:tour', 'done'));
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await page.getByRole('button', { name: /Infinite canvas/ }).click();
  const host = page.locator('.canvas-host');
  const box = (await host.boundingBox())!;
  const cx = box.x + box.width / 2, cy = box.y + box.height / 2;
  const command = async (name: string) => {
    await page.keyboard.press('Control+k');
    await page.getByRole('combobox', { name: /command|search/i }).fill(name);
    await page.keyboard.press('Enter');
  };
  await command('Flip the view');
  await expect(host).toHaveAttribute('style', /scaleX\(-1\)/);
  await page.getByRole('button', { name: 'Paint layer', exact: true }).click();
  await page.mouse.move(cx + 80, cy + 40);
  await page.mouse.down();
  await page.mouse.move(cx + 200, cy + 40, { steps: 10 });
  await page.mouse.up();
  const dark = () => page.screenshot({ clip: { x: cx + 130, y: cy + 38, width: 4, height: 4 } }).then((b) => b.toString('base64'));
  const painted = await dark();
  await command('Flip the view');
  // unflipped, the stroke is on the other side of the middle
  await expect.poll(dark).not.toBe(painted);

  await command('Figure and head references');
  const dialog = page.getByRole('dialog');
  const joint = dialog.locator('circle[data-bone="lLower"]');
  const before = (await joint.boundingBox())!;
  await page.mouse.move(before.x + 4, before.y + 4);
  await page.mouse.down();
  await page.mouse.move(before.x - 60, before.y - 60, { steps: 8 });
  await page.mouse.up();
  await expect.poll(async () => (await joint.boundingBox())!.y).toBeLessThan(before.y - 10);
  await dialog.getByRole('slider', { name: 'Turn the figure' }).fill('60');
  await dialog.screenshot({ path: 'test-results/mannequin.png' });
  expect(errors).toEqual([]);
});
