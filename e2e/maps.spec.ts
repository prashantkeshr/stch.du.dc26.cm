import { expect, test } from '@playwright/test';

const square = (x: number) => ({ type: 'Polygon', coordinates: [[[x, 0], [x + 8, 0], [x + 8, 8], [x, 8], [x, 0]]] });
// A stand-in for the real file, so tests download nothing.
const body = JSON.stringify({ type: 'FeatureCollection', features: [
  { properties: { NAME: 'India', CONTINENT: 'Asia', ADM0_A3: 'IND' }, geometry: square(0) },
  { properties: { NAME: 'France', CONTINENT: 'Europe', ADM0_A3: 'FRA' }, geometry: square(10) },
] });

test('a map is fetched only when asked, kept on the device, and can be removed', async ({ page, context }) => {
  let fetched = 0;
  await context.route('https://raw.githubusercontent.com/**', (route) => { fetched++; return route.fulfill({ body, contentType: 'text/plain', headers: { 'access-control-allow-origin': '*' } }); });
  await page.addInitScript(() => localStorage.setItem('dsketch:tour', 'done'));
  await page.goto('/');
  await page.getByRole('button', { name: /Infinite canvas/ }).click();
  const open = async () => {
    await page.getByRole('button', { name: 'Maps', exact: true }).click();
    return page.getByRole('dialog');
  };
  let dialog = await open();
  expect(fetched).toBe(0);
  await dialog.getByRole('button', { name: /Download World countries/ }).click();
  await dialog.getByLabel('Choose from World countries').selectOption('France');
  await dialog.getByRole('button', { name: 'Add to board' }).click();
  await expect(page.getByRole('heading', { name: 'France' })).toBeVisible();
  expect(fetched).toBe(1);

  await page.reload();
  dialog = await open();
  await expect(dialog.getByLabel('Choose from World countries')).toBeVisible();
  expect(fetched).toBe(1);
  await dialog.getByRole('button', { name: 'Remove World countries from this device' }).click();
  await expect(dialog.getByRole('button', { name: /Download World countries/ })).toBeVisible();
});
