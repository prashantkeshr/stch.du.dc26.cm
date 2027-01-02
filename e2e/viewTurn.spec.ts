import { expect, test, type Page, type Locator } from '@playwright/test';

test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('dsketch:tour', 'done'));
});

const open = async (page: Page) => {
  await page.goto('/');
  await page.getByRole('button', { name: /Infinite canvas/ }).click();
  await page.getByLabel('Drawing canvas').waitFor();
};
/** Two fingers that go round by `turn` degrees while their distance goes from `from` to `to`. */
const twoFingers = async (page: Page, turn: number, from: number, to: number) => {
  const cdp = await page.context().newCDPSession(page);
  const at = (i: number) => {
    const a = ((-45 + (turn * i) / 10) * Math.PI) / 180, d = from + ((to - from) * i) / 10;
    return [{ x: 195 - d * Math.cos(a), y: 450 - d * Math.sin(a), id: 0 }, { x: 195 + d * Math.cos(a), y: 450 + d * Math.sin(a), id: 1 }];
  };
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at(0) });
  for (let i = 1; i <= 10; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: at(i) });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
};
/** An upright box is as tall on screen as it is laid out. */
const tilt = (box: Locator) => box.evaluate((el) => Math.abs(el.getBoundingClientRect().height - (el as HTMLElement).offsetHeight));

test('a pinch that drifts round zooms without turning the board', async ({ page }) => {
  await open(page);
  await twoFingers(page, 24, 50, 130);
  await page.waitForTimeout(200);
  await expect(page.locator('.canvas-host')).not.toHaveAttribute('data-turned', /./);
});

test('a twist turns the board but not the panels over it, and one button levels it', async ({ page }) => {
  await open(page);
  await twoFingers(page, 40, 90, 90);
  const host = page.locator('.canvas-host');
  await expect(host).toHaveAttribute('data-turned', /./);

  await page.keyboard.press('p');
  const options = page.getByRole('toolbar', { name: 'Tool options' });
  await expect(options).toBeInViewport({ ratio: 1 });
  expect(await tilt(options)).toBeLessThan(2);

  await page.keyboard.press('n');
  await page.mouse.click(195, 450);
  await page.keyboard.press('Escape');
  const bar = page.getByRole('toolbar', { name: 'Selection' });
  await expect(bar).toBeVisible();
  expect(await tilt(bar)).toBeLessThan(2);

  await page.getByRole('button', { name: 'Level the view' }).click();
  await expect(host).not.toHaveAttribute('data-turned', /./);
  await expect(page.getByRole('button', { name: 'Level the view' })).toHaveCount(0);
});
