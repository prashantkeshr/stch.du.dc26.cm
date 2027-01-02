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
  const webm = await page.evaluate(async () => {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const ctx = c.getContext('2d')!;
    const recorder = new MediaRecorder(c.captureStream(30), { mimeType: 'video/webm' });
    const parts: Blob[] = [];
    recorder.ondataavailable = (e) => parts.push(e.data);
    recorder.start();
    for (let i = 0; i < 30; i++) { ctx.fillStyle = i % 2 ? '#f00' : '#0f0'; ctx.fillRect(0, 0, 64, 64); await new Promise((r) => setTimeout(r, 33)); }
    await new Promise((r) => { recorder.onstop = r; recorder.stop(); });
    return [...new Uint8Array(await new Blob(parts).arrayBuffer())];
  });
  await page.getByLabel('GIF or video file').setInputFiles({ name: 'clip.webm', mimeType: 'video/webm', buffer: Buffer.from(webm) });
  await expect.poll(() => tabs(page).count()).toBeGreaterThanOrEqual(5);
});
