import { expect, test } from '@playwright/test';

for (const path of ['/', '/help/', '/privacy/'])
  test(`the shared Dhurta footer is on ${path}`, async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('dsketch:tour', 'done'));
    await page.goto(path);
    const more = page.getByRole('navigation', { name: 'More from Dhurta' });
    await expect(more.getByRole('link')).toHaveCount(15);
    for (const name of ['Browser', 'Search', 'Suite', 'Sync', 'Career Studio', 'Prayogika', 'Senses', 'VEDA', 'KERNAL', 'Ganit', 'Telepathy', 'Voltara', 'Personality'])
      await expect(more.getByRole('link', { name, exact: true })).toHaveAttribute('href', /^https:\/\//);
    await expect(more.getByRole('link', { name: 'contact@dhurta.org' })).toHaveAttribute('href', 'mailto:contact@dhurta.org');
  });
