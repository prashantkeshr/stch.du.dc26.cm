import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => { localStorage.setItem('dsketch:tour', 'done'); localStorage.setItem('dsketch:ui', JSON.stringify({ steady: true })); });
  await page.goto('/');
  await page.getByRole('button', { name: /Infinite canvas/ }).click();
  await page.getByLabel('Drawing canvas').waitFor();
});

test('the word list is fetched only when spelling is turned on, and a wrong word can be put right', async ({ page }) => {
  const fetched: string[] = [];
  page.on('request', (r) => { if (/\.(dic|aff)$|libheif/.test(r.url())) fetched.push(r.url()); });
  await page.keyboard.press('t');
  await page.getByLabel('Drawing canvas').click({ position: { x: 300, y: 300 } });
  await page.keyboard.type('We recieve it');
  await page.keyboard.press('Escape');
  await page.keyboard.press('Control+k');
  await page.getByRole('combobox', { name: /command|search/i }).fill('Check board');
  await page.keyboard.press('Enter');
  const box = page.getByRole('dialog', { name: 'Check board' });
  await expect(box).toBeVisible();
  expect(fetched).toEqual([]);
  await box.getByRole('button', { name: /Check spelling/ }).click();
  await box.getByRole('button', { name: 'receive', exact: true }).click();
  await expect(box.getByText('No spelling mistakes found')).toBeVisible();
  await expect(page.getByText(/Says: We receive it/).first()).toBeAttached();
  expect(fetched.filter((u) => /\.(dic|aff)$/.test(u))).toHaveLength(1);
});

test('a HEIC photo opens as a picture', async ({ page }) => {
  await page.locator('input[accept*=".heic"]').setInputFiles('e2e/fixtures/red.heic');
  await expect(page.getByText(/red/).first()).toBeAttached({ timeout: 25_000 });
  await expect(page.locator('.layer', { hasText: 'red' })).toHaveCount(1);
});
