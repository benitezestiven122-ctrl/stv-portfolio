import { test, expect } from '@playwright/test';

// PUBLIC_STUDIO_URL is baked in at build time; run the suite with the same value used for `npm run build`.
const STUDIO = (process.env.PUBLIC_STUDIO_URL ?? '').trim();
const paths = ['/es/', '/en/', '/es/motion/', '/en/motion/'];

for (const path of paths) {
  test(`footer con contacto en ${path}`, async ({ page }) => {
    await page.goto(path);
    const footer = page.locator('footer[data-footer]');
    await expect(footer).toHaveCount(1);
    await expect(footer.locator('a[href^="mailto:"]')).toHaveCount(1);
    for (const name of ['Instagram', 'LinkedIn', 'Workana']) {
      await expect(footer.getByRole('link', { name })).toHaveAttribute('href', /^https:\/\//);
    }
  });
}

test('link Editar / Edit segun PUBLIC_STUDIO_URL', async ({ page }) => {
  for (const [path, label] of [['/es/', 'Editar'], ['/en/', 'Edit']] as const) {
    await page.goto(path);
    const edit = page.locator('footer a[data-footer-edit]');
    if (!STUDIO) {
      await expect(edit).toHaveCount(0);
      continue;
    }
    await expect(edit).toHaveText(label);
    await expect(edit).toHaveAttribute('href', STUDIO);
    await expect(edit).toHaveAttribute('target', '_blank');
    await expect(edit).toHaveAttribute('rel', 'nofollow noopener');
  }
});
