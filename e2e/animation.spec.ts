import { expect, test } from '@playwright/test';

test('the timeline copies a frame, fills in-betweens, holds and saves a video with sound', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('dsketch:tour', 'done'));
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto('/');
  await page.getByRole('button', { name: /Infinite canvas/ }).click();
  const host = page.locator('.canvas-host');
  const box = (await host.boundingBox())!;
  const cx = box.x + box.width / 2, cy = box.y + box.height / 2;
  await page.getByRole('button', { name: 'Rectangle', exact: true }).click();
  await page.mouse.move(cx - 100, cy);
  await page.mouse.down();
  await page.mouse.move(cx - 40, cy + 60, { steps: 5 });
  await page.mouse.up();
  const open = async () => {
    await page.keyboard.press('Control+k');
    await page.getByRole('combobox', { name: /command|search/i }).fill('Replay, video and recording');
    await page.keyboard.press('Enter');
  };
  const dialog = page.getByRole('dialog');
  await open();
  await dialog.getByRole('button', { name: 'Copy as next frame' }).click();
  await page.keyboard.press('Escape');
  for (let i = 0; i < 20; i++) await page.keyboard.press('Shift+ArrowRight');
  await open();
  await dialog.getByRole('button', { name: 'Frame 1', exact: true }).click();
  await dialog.getByRole('spinbutton', { name: 'Hold this frame' }).fill('2');
  await dialog.getByRole('button', { name: 'Fill to the next frame' }).click();
  await expect(dialog.getByRole('group', { name: 'Timeline' }).getByRole('button')).toHaveCount(5);
  // a short silent sound
  const rate = 8000, n = rate / 2, wav = Buffer.alloc(44 + n);
  wav.write('RIFF', 0); wav.writeUInt32LE(36 + n, 4); wav.write('WAVEfmt ', 8); wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(rate, 24); wav.writeUInt32LE(rate, 28); wav.writeUInt16LE(1, 32); wav.writeUInt16LE(8, 34); wav.write('data', 36); wav.writeUInt32LE(n, 40); wav.fill(128, 44);
  await dialog.getByLabel('Sound file').setInputFiles({ name: 'beep.wav', mimeType: 'audio/wav', buffer: wav });
  const saved = page.waitForEvent('download');
  await dialog.getByRole('button', { name: 'Save frames as video' }).click();
  expect((await saved).suggestedFilename()).toBe('animation.webm');
  await dialog.screenshot({ path: 'test-results/timeline.png' });
  expect(errors).toEqual([]);
});
