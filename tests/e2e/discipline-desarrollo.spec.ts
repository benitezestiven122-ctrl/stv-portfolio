import { test, expect, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';

// Item counts 1/4/12, shader-compile failure and dispose are covered by vitest
// (tests/unit/haloRing.test.tsx, tests/unit/halo.test.ts); here only the real data.
const ROOT = '[data-halo]';
const FRONT = '[data-halo-front]';
const URL_DEBUG = '/es/desarrollo/?haloDebug';

type Stats = Record<string, number>;

function collectErrors(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  return errors;
}

// three.js uploads a card texture the first time the card is drawn; the intro pops every
// card in by T.end (3 s), so count only once all covers are on the GPU.
async function settled(page: Page) {
  const covers = await page.locator('[data-halo] [role="option"]').count();
  await expect.poll(async () => (await stats(page)).textures, { timeout: 10000 }).toBe(covers);
}

async function ready(page: Page) {
  await expect(page.locator(ROOT)).toHaveAttribute('data-ready', 'true', { timeout: 10000 });
}

const stats = (page: Page) =>
  page.evaluate(() => ({ ...(window as unknown as { __haloStats: Record<string, number> }).__haloStats }));

test('halo ring renders, one WebGL canvas, CTA visible, no console errors', async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto('/es/desarrollo/');
  await ready(page);
  await expect(page.locator(ROOT)).toHaveAttribute('data-loaded', 'true', { timeout: 10000 });
  await expect(page.locator(FRONT)).toHaveAttribute('href', /^\/es\/desarrollo\/[^/]+\/$/);
  await expect(page.locator('[data-discipline-grid]')).toBeHidden();
  await expect(page.locator('[data-cta="contact"]')).toBeVisible();
  // ONE WebGL context: the ring canvas (the transition overlay is Canvas2D).
  await expect(page.locator('canvas:not([data-dither-transition])')).toHaveCount(1);
  await expect(page.locator(FRONT).locator('strong')).toHaveCSS('font-family', /mono|Courier/i);
  expect(errors).toEqual([]);
});

test('click on the front opens its href; goBack re-mounts with the same front', async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto('/es/desarrollo/');
  await ready(page);
  await page.locator(ROOT).focus();
  await page.keyboard.press('ArrowDown');
  await page.waitForTimeout(900);
  const front = page.locator(FRONT);
  const href = (await front.getAttribute('href'))!;
  const slug = (await front.getAttribute('data-slug'))!;
  await front.click();
  await expect(page).toHaveURL(new RegExp(`${href}$`));
  await page.goBack();
  await ready(page);
  await expect(page.locator(ROOT)).toHaveCount(1);
  await expect(page.locator(FRONT)).toHaveAttribute('data-slug', slug);
  await page.locator(ROOT).focus();
  await page.keyboard.press('ArrowDown');
  await expect(page.locator(FRONT)).not.toHaveAttribute('data-slug', slug, { timeout: 4000 });
  expect(errors).toEqual([]);
});

test('Enter on the carousel opens the front project', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/es/desarrollo/');
  await ready(page);
  const href = (await page.locator(FRONT).getAttribute('href'))!;
  await page.locator(ROOT).focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(new RegExp(`${href}$`));
});

test('reduced motion renders the static variant', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/en/desarrollo/');
  await ready(page);
  await expect(page.locator(ROOT)).toHaveAttribute('data-static', 'true');
});

test('failing covers fall back to the title card, never black', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route('**/placeholders/projects/**', (r) => r.abort());
  await page.goto(URL_DEBUG);
  await ready(page);
  await expect(page.locator(ROOT)).toHaveAttribute('data-loaded', 'true', { timeout: 10000 });
  const sources = await page.evaluate(() => (window as unknown as { __halo: { sources(): string[] } }).__halo.sources());
  expect(sources.length).toBeGreaterThan(0);
  expect(sources.every((s) => s === 'title')).toBe(true);
  await expect(page.locator(FRONT)).toBeVisible();
  expect(errors).toEqual([]);
});

test('without WebGL ProjectGrid is shown', async ({ page }) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...rest: unknown[]) {
      if (type.startsWith('webgl') || type === 'experimental-webgl') return null;
      return (original as (...a: unknown[]) => unknown).call(this, type, ...rest);
    } as typeof original;
  });
  await page.goto('/es/desarrollo/');
  await expect(page.locator('[data-discipline-grid]')).toBeVisible();
  await expect(page.locator('[data-discipline-grid] [data-project-card]').first()).toBeVisible();
  await expect(page.locator(ROOT)).toHaveCount(0);
  await expect(page.locator('[data-cta="contact"]')).toBeVisible();
});

test('memcheck: 3 mount/unmount cycles free every GL object', async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto(URL_DEBUG);
  await ready(page);
  await expect(page.locator(ROOT)).toHaveAttribute('data-loaded', 'true', { timeout: 10000 });
  await settled(page);
  const baseline: Stats = await stats(page);
  expect(baseline.contexts).toBe(1);
  expect(baseline.textures).toBeGreaterThan(0);
  for (let k = 0; k < 3; k++) {
    await page.locator(FRONT).click();
    await expect(page.locator(ROOT)).toHaveCount(0);
    const away: Stats = await stats(page);
    expect(Object.values(away).every((v) => v === 0)).toBe(true);
    await page.goBack();
    await ready(page);
    await expect(page.locator(ROOT)).toHaveAttribute('data-loaded', 'true', { timeout: 10000 });
    await settled(page);
    expect(await stats(page)).toEqual(baseline);
  }
  expect(errors).toEqual([]);
});

test('screens', async ({ page }, info) => {
  mkdirSync('test-results/screens', { recursive: true });
  await page.goto('/es/desarrollo/');
  await ready(page);
  await expect(page.locator(ROOT)).toHaveAttribute('data-loaded', 'true', { timeout: 10000 });
  await page.waitForTimeout(2800);
  await page.screenshot({ path: `test-results/screens/discipline-desarrollo-${info.project.name}.png` });
});
