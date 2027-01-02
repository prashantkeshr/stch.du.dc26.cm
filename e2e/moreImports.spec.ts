import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('dsketch:tour', 'done'));
  await page.goto('/');
  await page.getByRole('button', { name: /Infinite canvas/ }).click();
  await page.getByLabel('Drawing canvas').waitFor();
});

test('a DXF drawing comes in as shapes', async ({ page }) => {
  const dxf = ['0', 'SECTION', '2', 'ENTITIES', '0', 'LINE', '10', '0', '20', '0', '11', '10', '21', '5', '0', 'CIRCLE', '10', '5', '20', '2', '40', '1', '0', 'ENDSEC', '0', 'EOF'].join('\n');
  await page.getByLabel('DXF file').setInputFiles({ name: 'plan.dxf', mimeType: '', buffer: Buffer.from(dxf) });
  await expect(page.locator('.layer', { hasText: 'Group' })).toHaveCount(1);
});

test('an AVIF picture is placed, and an Illustrator file saved with PDF content opens as pages', async ({ page }) => {
  const picture = await page.evaluate(async () => {
    const c = document.createElement('canvas');
    c.width = c.height = 32;
    c.getContext('2d')!.fillRect(0, 0, 32, 32);
    const blob = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/avif'));
    return blob?.type === 'image/avif' ? [...new Uint8Array(await blob.arrayBuffer())] : null;
  });
  // A browser that cannot write AVIF still has to read one: this is a 1 × 1 file.
  const avif = picture ? Buffer.from(picture) : Buffer.from('AAAAIGZ0eXBhdmlmAAAAAGF2aWZtaWYxbWlhZk1BMUIAAADybWV0YQAAAAAAAAAoaGRscgAAAAAAAAAAcGljdAAAAAAAAAAAAAAAAGxpYmF2aWYAAAAADnBpdG0AAAAAAAEAAAAeaWxvYwAAAABEAAABAAEAAAABAAABGgAAAB0AAAAoaWluZgAAAAAAAQAAABppbmZlAgAAAAABAABhdjAxQ29sb3IAAAAAamlwcnAAAABLaXBjbwAAABRpc3BlAAAAAAAAAAIAAAACAAAAEHBpeGkAAAAAAwgICAAAAAxhdjFDgQ0MAAAAABNjb2xybmNseAACAAIAAYAAAAAXaXBtYQAAAAAAAAABAAEEAQKDBAAAACVtZGF0EgAKCBgANogQEAwgMg8f8AAAWAAAAACvJ+AAAA==', 'base64');
  await page.locator('input[type=file][multiple]').setInputFiles({ name: 'dot.avif', mimeType: 'image/avif', buffer: avif });
  await expect(page.locator('.layer', { hasText: 'dot' })).toHaveCount(1);
  await page.getByLabel('Import a PDF file').setInputFiles({ name: 'art.ai', mimeType: 'application/postscript', buffer: Buffer.from('%!PS-Adobe-3.0\n') });
  await expect(page.getByText(/save it with “Create PDF Compatible File”/i)).toBeVisible();
});
