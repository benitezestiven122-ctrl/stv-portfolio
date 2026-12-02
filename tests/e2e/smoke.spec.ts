import { test, expect } from '@playwright/test';

test('raíz redirige a /es/ y usa la fuente display', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveURL(/\/es\/$/, { timeout: 15000 });
  await page.waitForLoadState('load');
  const ff = await page.locator('main h1').first().evaluate(e => getComputedStyle(e).fontFamily);
  expect(ff).toContain('Sarpanch');
});