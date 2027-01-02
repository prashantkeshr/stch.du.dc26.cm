import { expect, test, type Page } from '@playwright/test';
import { encodeGif } from '../src/export/gif';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('dsketch:tour', 'done'));
  await page.goto('/');
  await page.getByRole('button', { name: /Infinite canvas/ }).click();
  await page.getByLabel('Drawing canvas').waitFor();
});
const tabs = (page: Page) => page.getByRole('tab', { name: /^Frame \d+$/ });

test('each picture of a GIF becomes a page', async ({ page }) => {
  const frame = (r: number, g: number) => new Uint8ClampedArray(Array.from({ length: 16 * 16 }, () => [r, g, 0, 255]).flat());
  const gif = encodeGif([frame(255, 0), frame(0, 255), frame(255, 255)], 16, 16, 100);
  await page.getByLabel('GIF or video file').setInputFiles({ name: 'three.gif', mimeType: 'image/gif', buffer: Buffer.from(gif) });
  await expect(tabs(page)).toHaveCount(3);
});

test('a video becomes pages too', async ({ page }) => {
  // About a second of red and green, recorded once: a recording made during the run comes out empty when the machine is busy.
  await page.getByLabel('GIF or video file').setInputFiles('e2e/fixtures/clip.webm');
  await expect.poll(() => tabs(page).count()).toBeGreaterThanOrEqual(5);
});

test('a long GIF keeps more than sixty frames', async ({ page }) => {
  const frames = Array.from({ length: 70 }, (_, i) => new Uint8ClampedArray(Array.from({ length: 64 }, () => [(i % 8) * 32, 0, 0, 255]).flat()));
  await page.getByLabel('GIF or video file').setInputFiles({ name: 'long.gif', mimeType: 'image/gif', buffer: Buffer.from(encodeGif(frames, 8, 8, 100)) });
  await expect(tabs(page)).toHaveCount(70, { timeout: 30_000 });
});
