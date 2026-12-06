import { test, expect, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';

// Item counts 1/4/12 are covered by vitest (tests/unit/worksWheel.test.tsx, tests/unit/wheel.test.ts);
// the static site only has the real data here.
const ROOT = '[data-wheel]';
const FRONT = '[data-wheel-front]';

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

/** Focus the wheel and press Enter: the ring opens into the drum (front card centred). */
async function openDrum(page: Page) {
  await page.locator(ROOT).focus();
  await page.keyboard.press('Enter');
  await expect(page.locator(ROOT)).toHaveAttribute('data-mode', 'drum');
  await expect(page.locator(FRONT)).toBeVisible();
}

test('wheel renders cards, CTA visible, no console errors', async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto('/es/ilustracion/');
  await ready(page);
  expect(await page.locator('[data-wheel-card]').count()).toBeGreaterThanOrEqual(1);
  await expect(page.locator(ROOT)).toHaveAttribute('data-mode', 'ring');
  await expect(page.locator(FRONT)).toHaveAttribute('href', /^\/es\/ilustracion\/[^/]+\/$/);
  await expect(page.locator('[data-discipline-grid]')).toBeHidden();
  await expect(page.locator('[data-cta="contact"]')).toBeVisible();
  // DOM-only: no WebGL canvas besides the page transition overlay.
  await expect(page.locator('canvas:not([data-dither-transition]):not([data-wheel-edge])')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('click on the front opens its href; goBack re-mounts on the same front', async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto('/es/ilustracion/');
  await ready(page);
  await openDrum(page);
  const first = (await page.locator(FRONT).getAttribute('data-slug'))!;
  await page.keyboard.press('ArrowDown');
  await expect(page.locator(FRONT)).not.toHaveAttribute('data-slug', first);
  await expect(page.locator('[data-wheel-index] button[aria-current="true"]')).toHaveCount(1);
  const front = page.locator(FRONT);
  const href = (await front.getAttribute('href'))!;
  const slug = (await front.getAttribute('data-slug'))!;
  await front.click();
  await expect(page).toHaveURL(new RegExp(`${href}$`));
  await expect(page.locator('[data-project-detail]')).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(/\/es\/ilustracion\/$/);
  await ready(page);
  await expect(page.locator(ROOT)).toHaveCount(1);
  await expect(page.locator(ROOT)).toHaveAttribute('data-mode', 'drum');
  await expect(page.locator(FRONT)).toHaveAttribute('data-slug', slug);
  expect(errors).toEqual([]);
});

test('clicking the centred card opens its href', async ({ page }) => {
  await page.goto('/es/ilustracion/');
  await ready(page);
  await openDrum(page);
  const slug = (await page.locator(FRONT).getAttribute('data-slug'))!;
  const href = (await page.locator(FRONT).getAttribute('href'))!;
  // Wait for the drum to settle, then click the middle of the stage (the front card).
  await expect.poll(() => page.locator(`[data-wheel-card][data-slug="${slug}"]`).evaluate((el) => getComputedStyle(el).opacity)).toBe('1');
  const box = (await page.locator('[data-wheel-stage]').boundingBox())!;
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await expect(page).toHaveURL(new RegExp(`${href}$`));
});

test('Enter on the focused wheel opens the drum, then the front item', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/es/ilustracion/');
  await ready(page);
  await openDrum(page);
  const href = (await page.locator(FRONT).getAttribute('href'))!;
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(new RegExp(`${href}$`));
});

test('arrow keys change the front item', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/es/ilustracion/');
  await ready(page);
  await openDrum(page);
  const before = await page.locator(FRONT).getAttribute('data-slug');
  await page.keyboard.press('ArrowDown');
  await expect(page.locator(FRONT)).not.toHaveAttribute('data-slug', before!);
});

test('reduced motion renders the static variant', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/en/ilustracion/');
  await ready(page);
  await expect(page.locator(ROOT)).toHaveAttribute('data-static', 'true');
});

test('failing covers fall back to placeholder/CRT card, never black', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route('**/placeholders/projects/**', (r) => r.abort());
  await page.goto('/es/ilustracion/');
  await ready(page);
  const card = page.locator('[data-wheel-card]').first();
  await expect(card.locator('img')).toHaveJSProperty('hidden', true, { timeout: 8000 });
  await expect(card.locator('.wheel-name')).not.toBeEmpty();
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
  await page.goto('/es/ilustracion/');
  await expect(page.locator('[data-discipline-grid]')).toBeVisible();
  await expect(page.locator('[data-discipline-grid] [data-project-card]').first()).toBeVisible();
  await expect(page.locator(ROOT)).toHaveCount(0);
  await expect(page.locator('[data-cta="contact"]')).toBeVisible();
});

test('screens', async ({ page }, info) => {
  mkdirSync('test-results/screens', { recursive: true });
  await page.goto('/es/ilustracion/');
  await ready(page);
  await page.waitForTimeout(400);
  await page.screenshot({ path: `test-results/screens/discipline-ilustracion-${info.project.name}.png` });
  await openDrum(page);
  await page.waitForTimeout(900);
  await page.screenshot({ path: `test-results/screens/discipline-ilustracion-drum-${info.project.name}.png` });
});
