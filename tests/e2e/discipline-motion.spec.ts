import { test, expect, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';

// Item counts 1/4/12 are covered by vitest (tests/unit/endlessCorridor.test.tsx);
// the static site only has the real data here.
const ROOT = '[data-corridor]';
const FRONT = '[data-corridor-front]';

function collectErrors(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  return errors;
}

async function ready(page: Page) {
  await expect(page.locator(ROOT)).toHaveAttribute('data-ready', 'true', { timeout: 10000 });
}

test('corridor renders covers, CTA visible, no console errors', async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto('/es/motion/');
  await ready(page);
  expect(await page.locator('[data-corridor-plane]').count()).toBeGreaterThanOrEqual(8);
  await expect(page.locator(FRONT)).toHaveAttribute('href', /^\/es\/motion\/[^/]+\/$/);
  await expect(page.locator('[data-discipline-grid]')).toBeHidden();
  await expect(page.locator('[data-cta="contact"]')).toBeVisible();
  // DOM-only: no WebGL canvas besides the page transition overlay.
  await expect(page.locator('canvas:not([data-dither-transition]):not([data-corridor-edge])')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('click on the front opens its href; goBack re-mounts with the same front', async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto('/es/motion/');
  await ready(page);
  const front = page.locator(FRONT);
  const href = (await front.getAttribute('href'))!;
  const slug = (await front.getAttribute('data-slug'))!;
  await front.click();
  await expect(page).toHaveURL(new RegExp(`${href}$`));
  await expect(page.locator('[data-project-detail]')).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(/\/es\/motion\/$/);
  await ready(page);
  await expect(page.locator(ROOT)).toHaveCount(1);
  // Front is restored to the opened project (it may have advanced by one slot since).
  const items = await page.locator('[data-corridor-plane]').evaluateAll((els) => els.map((e) => e.getAttribute('data-slug')));
  const now = await page.locator(FRONT).getAttribute('data-slug');
  const order = [...new Set(items)];
  const dist = (order.indexOf(now!) - order.indexOf(slug) + order.length) % order.length;
  expect(dist === 0 || dist === order.length - 1 || dist === 1).toBe(true);
  expect(errors).toEqual([]);
});

test('Enter on the focused corridor opens the front item', async ({ page }) => {
  await page.goto('/es/motion/');
  await ready(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.reload();
  await ready(page);
  await page.locator(ROOT).focus();
  const href = (await page.locator(FRONT).getAttribute('href'))!;
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(new RegExp(`${href}$`));
});

test('arrow keys change the front item', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/es/motion/');
  await ready(page);
  const before = await page.locator(FRONT).getAttribute('data-slug');
  await page.locator(ROOT).focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.locator(FRONT)).not.toHaveAttribute('data-slug', before!);
});

test('reduced motion renders the static variant', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/en/motion/');
  await ready(page);
  await expect(page.locator(ROOT)).toHaveAttribute('data-static', 'true');
});

test('failing covers fall back to placeholder/CRT card, never black', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route('**/placeholders/projects/**', (r) => r.abort());
  await page.goto('/es/motion/');
  await ready(page);
  const plane = page.locator('[data-corridor-plane]').first();
  await expect(plane.locator('img')).toBeHidden({ timeout: 8000 });
  await expect(plane.locator('.crt-name')).not.toBeEmpty();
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
  await page.goto('/es/motion/');
  await expect(page.locator('[data-discipline-grid]')).toBeVisible();
  await expect(page.locator('[data-discipline-grid] [data-project-card]').first()).toBeVisible();
  await expect(page.locator(ROOT)).toHaveCount(0);
  await expect(page.locator('[data-cta="contact"]')).toBeVisible();
});

test('screens', async ({ page }, info) => {
  mkdirSync('test-results/screens', { recursive: true });
  await page.goto('/es/motion/');
  await ready(page);
  await page.waitForTimeout(600);
  await page.screenshot({ path: `test-results/screens/discipline-motion-${info.project.name}.png` });
});
