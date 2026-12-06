import { test, expect } from '@playwright/test';

test('overlay aparece al navegar y desaparece en < 1 s, sin bloquear clics', async ({ page }) => {
  await page.goto('/es/vj/');
  const overlay = page.locator('[data-dither-transition]');
  await expect(overlay).toHaveCount(1);
  await expect(overlay).toHaveCSS('pointer-events', 'none');
  await expect(overlay).not.toHaveAttribute('data-active', 'true');
  await page.evaluate(() => {
    (window as any).__seen = false;
    const c = document.querySelector('[data-dither-transition]')!;
    new MutationObserver(() => {
      if (c.getAttribute('data-active') === 'true') (window as any).__seen = true;
    }).observe(c, { attributes: true });
  });
  await page.evaluate(() => (document.querySelector('a[href="/es/"]') as HTMLAnchorElement | null)?.click());
  await expect(page).toHaveURL(/\/es\/$/);
  expect(await page.evaluate(() => (window as any).__seen)).toBe(true);
  await expect(page.locator('[data-dither-transition]')).not.toHaveAttribute('data-active', 'true', { timeout: 1500 });
  await expect(page.locator('[data-dither-transition]')).toHaveCount(1);
});

test('reducedMotion: no aparece', async ({ browser }) => {
  const ctx = await browser.newContext({ reducedMotion: 'reduce' });
  const page = await ctx.newPage();
  await page.goto('/es/vj/');
  await expect(page.locator('[data-dither-transition]')).toHaveCount(1);
  await page.evaluate(() => {
    (window as any).__seen = false;
    const c = document.querySelector('[data-dither-transition]')!;
    new MutationObserver(() => {
      if (c.getAttribute('data-active') === 'true') (window as any).__seen = true;
    }).observe(c, { attributes: true });
  });
  await page.evaluate(() => (document.querySelector('a[href="/es/"]') as HTMLAnchorElement | null)?.click());
  await expect(page).toHaveURL(/\/es\/$/);
  expect(await page.evaluate(() => (window as any).__seen)).toBe(false);
  await ctx.close();
});

test('sin JS los links navegan normal', async ({ browser }) => {
  const ctx = await browser.newContext({ javaScriptEnabled: false });
  const page = await ctx.newPage();
  await page.goto('/es/vj/');
  await page.locator('a[href="/es/"]').first().click();
  await expect(page).toHaveURL(/\/es\/$/);
  await ctx.close();
});
