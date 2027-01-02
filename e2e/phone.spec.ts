import { expect, test, type Page } from '@playwright/test';

test.use({ hasTouch: true, isMobile: true });
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('dsketch:tour', 'done'));
});

const open = async (page: Page, width: number, height: number) => {
  await page.setViewportSize({ width, height });
  await page.goto('/');
};
const picture = async (page: Page) => {
  await page.getByRole('button', { name: /Infinite canvas/ }).click();
  await expect(page.getByLabel('Drawing canvas')).toBeVisible();
  const data = await page.evaluate(() => { const c = document.createElement('canvas'); c.width = 360; c.height = 240; const g = c.getContext('2d')!; g.fillStyle = '#1b6ca8'; g.fillRect(0, 0, 360, 240); return c.toDataURL().split(',')[1]; });
  await page.locator('input[type=file][multiple]').first().setInputFiles({ name: 'p.png', mimeType: 'image/png', buffer: Buffer.from(data, 'base64') });
  await expect(page.getByRole('toolbar', { name: 'Selection' })).toBeVisible();
};
const retouch = async (page: Page) => {
  const button = page.getByRole('button', { name: 'Retouch and select' });
  if (!(await button.isVisible())) await page.getByRole('button', { name: /inspector|properties|panel/i }).first().click();
  await button.click();
};

test('a small phone shows the whole start header', async ({ page }) => {
  await open(page, 360, 640);
  await expect(page.getByRole('button', { name: 'Open file' })).toBeInViewport({ ratio: 1 });
});

for (const [name, width, height] of [['upright', 360, 640], ['sideways', 844, 390]] as const)
  test(`phone ${name}: retouch shows the picture and keeps Apply in reach`, async ({ page }) => {
    await open(page, width, height);
    await picture(page);
    await expect(page.getByRole('button', { name: 'More actions' })).toBeInViewport({ ratio: 1 });
    await retouch(page);
    await expect(page.getByLabel('Picture', { exact: true })).toBeInViewport({ ratio: 0.9 });
    await expect(page.getByRole('button', { name: 'Apply', exact: true })).toBeInViewport({ ratio: 1 });
  });

for (const [name, width, height] of [['upright', 360, 640], ['sideways', 844, 390]] as const)
  test(`phone ${name}: paint options fold away and leave room to paint`, async ({ page }) => {
    await open(page, width, height);
    await page.getByRole('button', { name: /Infinite canvas/ }).click();
    await page.getByLabel('Drawing canvas').waitFor();
    await page.keyboard.press('i');
    const options = page.getByRole('toolbar', { name: 'Tool options' });
    await expect(options.getByRole('button', { name: 'Show again' })).toBeInViewport({ ratio: 1 });
    await expect(options.getByRole('combobox', { name: 'Paint medium' })).toBeHidden();
    expect((await options.boundingBox())!.height).toBeLessThan(height * (width < 700 ? 0.4 : 0.55));
    await options.getByRole('button', { name: 'More options' }).click();
    await expect(options.getByRole('combobox', { name: 'Paint medium' })).toBeVisible();
    await options.getByRole('button', { name: 'Brush settings' }).click();
    const dialog = page.getByRole('dialog');
    const flow = (await dialog.getByRole('slider', { name: 'Flow' }).boundingBox())!;
    expect(flow.width).toBeGreaterThan(100);
    expect(await dialog.evaluate((d) => [...d.querySelectorAll('input, select, button')].filter((e) => e.getBoundingClientRect().right > d.getBoundingClientRect().right + 1).length)).toBe(0);
  });

test('on touch the tips speak of tapping, not hovering or key presses', async ({ page }) => {
  await page.addInitScript(() => localStorage.removeItem('dsketch:tour'));
  await open(page, 390, 844);
  await page.getByRole('button', { name: /Infinite canvas/ }).click();
  const tips = page.getByRole('region', { name: 'Tips' });
  for (let i = 0; i < 4; i++) {
    await expect(tips).not.toContainText(/hover|Ctrl|along the edge/i);
    if (i < 3) await tips.getByRole('button', { name: 'Next' }).click();
  }
});

test('on touch the menu shows no keyboard shortcuts', async ({ page }) => {
  await open(page, 390, 844);
  await page.getByRole('button', { name: /Infinite canvas/ }).click();
  await page.getByRole('button', { name: /main menu|^menu$/i }).first().click();
  await expect(page.getByText('Save version', { exact: true })).toBeVisible();
  await expect(page.locator('button kbd:visible')).toHaveCount(0);
});

test('on touch rulers start off, even for someone with saved settings, and stay on once chosen', async ({ page }) => {
  // settings kept from before rulers were off on touch
  await page.addInitScript(() => { if (!localStorage.getItem('dsketch:prefs')) localStorage.setItem('dsketch:prefs', JSON.stringify({ grid: true, snap: true, rulers: true, minimap: true })); });
  await open(page, 390, 844);
  await page.getByRole('button', { name: /Infinite canvas/ }).click();
  // page settings show with the select tool; a blank board starts with the pen
  const panel = async () => { await page.getByLabel('Drawing canvas').waitFor(); await page.keyboard.press('v'); await page.getByRole('button', { name: /inspector|properties|panel/i }).first().click(); };
  const rulers = page.getByRole('checkbox', { name: 'Rulers' });
  await panel();
  await expect(rulers).not.toBeChecked();
  await rulers.check();
  await page.waitForTimeout(1200);
  await page.reload();
  await panel();
  await expect(rulers).toBeChecked();
});

test('the phone tool bar scrolls to reach every tool', async ({ page }) => {
  await open(page, 360, 740);
  await page.getByRole('button', { name: /Infinite canvas/ }).click();
  const bar = page.getByRole('navigation', { name: 'Tools' });
  const last = bar.getByRole('button', { name: 'Print', exact: true });
  await expect(bar.getByRole('button', { name: 'Highlighter', exact: true })).toBeVisible();
  await expect(last).not.toBeInViewport();
  expect(await bar.evaluate((el) => el.scrollWidth > el.clientWidth && getComputedStyle(el).overflowX)).toBe('auto');
  await last.scrollIntoViewIfNeeded();
  await expect(last).toBeInViewport({ ratio: 1 });
  await expect(bar.getByRole('button', { name: 'All tools' })).toBeInViewport({ ratio: 1 });
});
