import { test, expect } from '@playwright/test';

test('disciplina lista 4 cards con titulo y leyenda', async ({ page }) => {
  await page.goto('/en/vj/');
  await expect(page.locator('[data-group]')).toHaveCount(1);
  const cards = page.locator('[data-project-card]');
  await expect(cards).toHaveCount(4);
  for (let i = 0; i < 4; i++) {
    await expect(cards.nth(i).locator('h2')).not.toBeEmpty();
    await expect(cards.nth(i).locator('p')).not.toBeEmpty();
  }
});

test('clic abre el detalle y goBack vuelve a la disciplina', async ({ page }) => {
  await page.goto('/en/vj/');
  const first = page.locator('[data-project-card] a').first();
  const href = await first.getAttribute('href');
  expect(href).toMatch(/^\/en\/vj\/[^/]+\/$/);
  await first.click();
  await expect(page).toHaveURL(new RegExp(`${href}$`));
  await expect(page.locator('[data-project-detail]')).toBeVisible();
  await expect(page.locator('[data-cta="contact"]')).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(/\/en\/vj\/$/);
  await expect(page.locator('[data-project-card]')).toHaveCount(4);
});

test('detalle directo: sin intro, con CTA y sin errores de consola', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.goto('/es/3d/proyecto-1/');
  await expect(page.locator('[data-project-detail]')).toBeVisible();
  await expect(page.locator('[data-cta="contact"]')).toBeVisible();
  await expect(page.locator('canvas')).toHaveCount(0);
  await expect(page.locator('[data-section="intro"]')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('selector de idioma en proyecto lleva al mismo proyecto', async ({ page }) => {
  await page.goto('/es/3d/proyecto-2/');
  await page.locator('[data-locale-switch]').click();
  await expect(page).toHaveURL(/\/en\/3d\/proyecto-2\/$/);
});

test('proyecto inexistente da 404', async ({ page }) => {
  const res = await page.goto('/es/3d/no-existe/');
  expect(res?.status()).toBe(404);
});
