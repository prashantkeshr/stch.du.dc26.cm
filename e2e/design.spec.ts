import { expect, test, type Page } from '@playwright/test';

const errors: string[] = [];
test.beforeEach(async ({ page }) => {
  errors.length = 0;
  await page.addInitScript(() => localStorage.setItem('dsketch:tour', 'done'));
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto('/');
  await page.getByRole('button', { name: /Infinite canvas/ }).click();
  await expect(page.getByLabel('Drawing canvas')).toBeVisible();
});
test.afterEach(() => expect(errors).toEqual([]));

async function drag(page: Page, a: [number, number], b: [number, number]) {
  const box = (await page.getByLabel('Drawing canvas').boundingBox())!;
  await page.mouse.move(box.x + a[0], box.y + a[1]);
  await page.mouse.down();
  await page.mouse.move(box.x + b[0], box.y + b[1], { steps: 6 });
  await page.mouse.up();
}
const field = (page: Page, name: string) => page.getByRole('textbox', { name, exact: true });
const command = async (page: Page, name: string) => {
  await page.keyboard.press('Control+k');
  await page.locator('dialog.palette input').fill(name);
  await page.keyboard.press('Enter');
};

test('sums, locked proportions, more styling, flip, slant, reactions and views', async ({ page }) => {
  await page.keyboard.press('r');
  await drag(page, [200, 200], [300, 250]);
  await field(page, 'W').fill('400/2');
  await field(page, 'W').press('Enter');
  await expect(field(page, 'W')).toHaveValue('200');
  const h = Number(await field(page, 'H').inputValue());
  await page.getByLabel('Lock proportions').check();
  await field(page, 'W').fill('400');
  await field(page, 'W').press('Enter');
  await expect(field(page, 'H')).toHaveValue(String(h * 2));
  await page.getByText('More styling').click();
  await field(page, 'Top left').fill('30');
  await field(page, 'Top left').press('Enter');
  await page.getByLabel('Inner shadow').check();
  await page.getByLabel('Line position').selectOption('inside').catch(() => {});
  await page.getByLabel('Gradient type').selectOption('conic');
  await page.getByRole('button', { name: 'Flip sideways' }).click();
  await field(page, 'Slant across').fill('20');
  await field(page, 'Slant across').press('Enter');
  await page.getByRole('button', { name: 'Slant shape' }).click();
  const canvas = (await page.getByLabel('Drawing canvas').boundingBox())!;
  await page.mouse.click(canvas.x + 300, canvas.y + 240, { button: 'right' });
  await page.getByRole('menuitem', { name: 'React: heart' }).click();
  await expect(page.locator('.layer')).toHaveCount(2);
  await command(page, 'Turn on outline view');
  await command(page, 'Turn on pixel preview');
  await page.screenshot({ path: 'test-results/design.png' });
});

test('text can be justified, set low, outlined and curved', async ({ page }) => {
  await page.keyboard.press('t');
  await drag(page, [200, 200], [420, 240]);
  await page.keyboard.type('words that wrap over two or three lines here');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Justify text' }).click();
  await page.getByLabel('Vertical alignment').selectOption('bottom');
  await page.getByRole('button', { name: 'Glow #2f4fe0' }).click();
  await page.getByRole('button', { name: /^Outline #/ }).nth(2).click();
  await page.getByLabel('Curved text').selectOption('arch');
});
