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

const menu = async (page: Page, item: string) => {
  await page.getByRole('button', { name: 'Main menu' }).click();
  await page.getByRole('menuitem', { name: item }).click();
};

test('code becomes drawings: Python-style, CSS and Mermaid', async ({ page }) => {
  for (const language of ['python', 'css', 'diagram']) {
    await menu(page, 'Draw with code');
    await page.getByLabel('Code language').selectOption(language);
    await page.getByRole('button', { name: 'Draw it' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await page.screenshot({ path: `test-results/code-${language}.png` });
    await page.keyboard.press('Delete');
  }
  await menu(page, 'Draw with code');
  await page.getByLabel('Code', { exact: true }).fill('jump(3)');
  await page.getByRole('button', { name: 'Draw it' }).click();
  await expect(page.getByRole('alert')).toContainText('no command "jump"');
});
