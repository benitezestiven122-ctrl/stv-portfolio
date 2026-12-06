import { test, expect, type Page } from '@playwright/test';

// Every discipline has its own component; ProjectGrid is what a visitor sees when it
// cannot run (no WebGL / weak GPU, render failure, or no JS via <noscript>). These tests
// exercise ProjectGrid through that fallback path, on a discipline that has a component.
async function withoutWebGL(page: Page) {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...rest: unknown[]) {
      if (type.startsWith('webgl') || type === 'experimental-webgl') return null;
      return (original as (...a: unknown[]) => unknown).call(this, type, ...rest);
    } as typeof original;
  });
}

const GRID_CARDS = '[data-discipline-grid] [data-project-card]';

test('fallback: disciplina lista 6 cards con titulo y leyenda', async ({ page }) => {
  await withoutWebGL(page);
  await page.goto('/en/motion/');
  await expect(page.locator('[data-pattern]')).toHaveCount(1);
  await expect(page.locator('[data-discipline-grid]')).toBeVisible();
  const cards = page.locator(GRID_CARDS);
  await expect(cards).toHaveCount(6);
  for (let i = 0; i < 6; i++) {
    await expect(cards.nth(i).locator('h2')).not.toBeEmpty();
    await expect(cards.nth(i).locator('p')).not.toBeEmpty();
  }
});

test('fallback: clic abre el detalle y goBack vuelve a la disciplina', async ({ page }) => {
  await withoutWebGL(page);
  await page.goto('/en/motion/');
  const first = page.locator(`${GRID_CARDS} a`).first();
  const href = await first.getAttribute('href');
  expect(href).toMatch(/^\/en\/motion\/[^/]+\/$/);
  await first.click();
  await expect(page).toHaveURL(new RegExp(`${href}$`));
  await expect(page.locator('[data-project-detail]')).toBeVisible();
  await expect(page.locator('[data-cta="contact"]')).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(/\/en\/motion\/$/);
  await expect(page.locator(GRID_CARDS)).toHaveCount(6);
});

test('sin JS: ProjectGrid llega en el HTML (<noscript>)', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto('/en/ilustracion/');
  await expect(page.locator('[data-project-card]:visible')).toHaveCount(6);
  await context.close();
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
  await withoutWebGL(page); // soft navigation from a ProjectGrid card (fallback path)
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/en/motion/');
  await page.locator(`${GRID_CARDS} a`).first().click();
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

// Task 9: morph gallery on the project detail page (placeholder projects have 3 images).
const MORPH = '[data-morph-gallery]';
const MORPH_DETAIL = '/es/motion/proyecto-1/';

test('galería morph: flecha derecha transiciona con canvas y avanza el índice', async ({ page }) => {
  await page.goto(MORPH_DETAIL);
  const gallery = page.locator(MORPH);
  await expect(gallery).toHaveAttribute('data-morph-mode', 'morph');
  await expect(page.locator('[data-morph-index]')).toHaveText('1 / 3');
  await page.locator('[data-morph-next]').click();
  await expect(page.locator('[data-morph-index]')).toHaveText('2 / 3');
  // The dissolve plays on a canvas over the images; it is removed once the next image shows.
  await expect(page.locator('[data-morph-canvas]')).toHaveCount(1);
  await expect(gallery).toHaveAttribute('data-morph-shown', '1');
  await expect(page.locator('[data-morph-canvas]')).toHaveCount(0);
  await expect(page.locator(`${MORPH} img[data-morph-slide]`).nth(1)).toHaveAttribute('data-active', '');
  // No GPU objects left behind (contexts/programs/buffers/textures).
  const stats = await page.evaluate(() => (window as unknown as { __morphStats: Record<string, number> }).__morphStats);
  expect(Object.values(stats).every((v) => v === 0)).toBe(true);
});

test('galería morph: teclado y swipe', async ({ page }) => {
  await page.goto(MORPH_DETAIL);
  const gallery = page.locator(MORPH);
  await expect(gallery).toHaveAttribute('data-morph-mode', 'morph');
  await gallery.focus();
  await page.keyboard.press('ArrowLeft');
  await expect(page.locator('[data-morph-index]')).toHaveText('3 / 3');
  await expect(gallery).toHaveAttribute('data-morph-shown', '2');
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('[data-morph-index]')).toHaveText('1 / 3');
  await expect(gallery).toHaveAttribute('data-morph-shown', '0');
  const box = (await page.locator('[data-morph-stage]').boundingBox())!;
  const y = box.y + box.height * 0.8;
  await page.mouse.move(box.x + box.width * 0.7, y);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.3, y, { steps: 5 });
  await page.mouse.up();
  await expect(page.locator('[data-morph-index]')).toHaveText('2 / 3');
});

test('galería morph sin WebGL: fundido simple, sin canvas', async ({ page }) => {
  await withoutWebGL(page);
  await page.goto(MORPH_DETAIL);
  const gallery = page.locator(MORPH);
  await expect(gallery).toHaveAttribute('data-morph-mode', 'fade');
  await page.locator('[data-morph-next]').click();
  await expect(page.locator('[data-morph-index]')).toHaveText('2 / 3');
  await expect(gallery).toHaveAttribute('data-morph-shown', '1');
  await expect(page.locator('[data-morph-canvas]')).toHaveCount(0);
  const transition = await page.locator(`${MORPH} img[data-morph-slide]`).nth(1).evaluate((el) => getComputedStyle(el).transitionProperty);
  expect(transition).toContain('opacity');
});
