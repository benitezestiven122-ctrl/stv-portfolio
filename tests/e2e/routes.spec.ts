import { test, expect } from '@playwright/test';

test('disciplina lista 6 cards con titulo y leyenda', async ({ page }) => {
  await page.goto('/en/ilustracion/');
  await expect(page.locator('[data-pattern]')).toHaveCount(1);
  const cards = page.locator('[data-project-card]');
  await expect(cards).toHaveCount(6);
  for (let i = 0; i < 6; i++) {
    await expect(cards.nth(i).locator('h2')).not.toBeEmpty();
    await expect(cards.nth(i).locator('p')).not.toBeEmpty();
  }
});

test('clic abre el detalle y goBack vuelve a la disciplina', async ({ page }) => {
  await page.goto('/en/ilustracion/');
  const first = page.locator('[data-project-card] a').first();
  const href = await first.getAttribute('href');
  expect(href).toMatch(/^\/en\/ilustracion\/[^/]+\/$/);
  await first.click();
  await expect(page).toHaveURL(new RegExp(`${href}$`));
  await expect(page.locator('[data-project-detail]')).toBeVisible();
  await expect(page.locator('[data-cta="contact"]')).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(/\/en\/ilustracion\/$/);
  await expect(page.locator('[data-project-card]')).toHaveCount(6);
});

test('detalle directo: sin intro, con CTA y sin errores de consola', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.goto('/es/motion/proyecto-1/');
  await expect(page.locator('[data-project-detail]')).toBeVisible();
  await expect(page.locator('[data-cta="contact"]')).toBeVisible();
  await expect(page.locator('canvas:not([data-dither-transition])')).toHaveCount(0);
  await expect(page.locator('[data-section="intro"]')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('selector de idioma en proyecto lleva al mismo proyecto', async ({ page }) => {
  await page.goto('/es/motion/proyecto-2/');
  await page.locator('[data-locale-switch]').click();
  await expect(page).toHaveURL(/\/en\/motion\/proyecto-2\/$/);
});

test('proyecto inexistente da 404', async ({ page }) => {
  const res = await page.goto('/es/motion/no-existe/');
  expect(res?.status()).toBe(404);
});

test('menu movil funciona tras navegacion suave (abrir y Escape)', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/en/ilustracion/');
  await page.locator('[data-project-card] a').first().click();
  await expect(page.locator('[data-project-detail]')).toBeVisible();
  const toggle = page.locator('[data-menu-toggle]');
  const menu = page.locator('[data-mobile-menu]');
  await toggle.click();
  await expect(menu).toBeVisible();
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
});

for (const path of ['/es/', '/es/motion/', '/es/motion/proyecto-1/']) {
  test(`sin overflow horizontal en ${path}`, async ({ page }) => {
    await page.goto(path);
    await page.waitForLoadState('networkidle');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });
}

test('404 page: noindex, sin canonical, enlaces a /es/ y /en/', async ({ page }) => {
  await page.goto('/404.html');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex');
  await expect(page.locator('link[rel="canonical"]')).toHaveCount(0);
  await expect(page.locator('link[hreflang]')).toHaveCount(0);
  await expect(page.locator('a[href="/es/"]')).toHaveCount(1);
  await expect(page.locator('a[href="/en/"]')).toHaveCount(1);
});

test('menu movil se cierra tras tocar un enlace', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/es/');
  const toggle = page.locator('[data-menu-toggle]');
  await expect(toggle).toHaveAttribute('aria-controls', 'stv-mobile-menu');
  await toggle.click();
  await expect(page.locator('[data-mobile-menu]')).toBeVisible();
  await page.locator('[data-mobile-menu] a').last().click();
  await expect(page.locator('[data-mobile-menu]')).toBeHidden();
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
});

test('/es/3d/ ya no existe (404)', async ({ page }) => {
  const res = await page.goto('/es/3d/');
  expect(res?.status()).toBe(404);
});
