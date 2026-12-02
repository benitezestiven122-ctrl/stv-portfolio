import { test, expect, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';

const CANVAS = 'canvas[data-scene="intro"]';

async function ready(page: Page) {
  await page.goto('/es/');
  await expect(page.locator(CANVAS)).toHaveAttribute('data-ready', 'true', { timeout: 8000 });
}

/** Capture the canvas as a data URL by drawing it into a 2D canvas right after a frame. */
async function grab(page: Page): Promise<string> {
  return page.evaluate(
    () =>
      new Promise<string>((resolve) => {
        requestAnimationFrame(() => {
          const c = document.querySelector('canvas[data-scene="intro"]') as HTMLCanvasElement;
          const o = document.createElement('canvas');
          o.width = 160;
          o.height = 90;
          o.getContext('2d')!.drawImage(c, 0, 0, 160, 90);
          resolve(o.toDataURL('image/png'));
        });
      }),
  );
}

test('intro canvas gets ready under 8s', async ({ page }) => {
  await ready(page);
});

test('intro canvas has pixel variance', async ({ page }) => {
  await ready(page);
  await page.waitForTimeout(4500);
  const v = await page.evaluate(() => {
    const c = document.querySelector('canvas[data-scene="intro"]') as HTMLCanvasElement;
    const o = document.createElement('canvas');
    o.width = 96;
    o.height = 54;
    const g = o.getContext('2d')!;
    return new Promise<number>((resolve) =>
      requestAnimationFrame(() => {
        g.drawImage(c, 0, 0, 96, 54);
        const d = g.getImageData(0, 0, 96, 54).data;
        let sum = 0, sum2 = 0, n = 0;
        for (let i = 0; i < d.length; i += 4) {
          const l = (d[i] + d[i + 1] + d[i + 2]) / 3;
          sum += l; sum2 += l * l; n++;
        }
        const mean = sum / n;
        resolve(sum2 / n - mean * mean);
      }),
    );
  });
  expect(v).toBeGreaterThan(40);
  mkdirSync('tests/e2e/__screens__', { recursive: true });
  await page.locator(CANVAS).screenshot({ path: 'tests/e2e/__screens__/intro.png' });
});

test('reduced motion renders a static scene', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await ready(page);
  await page.waitForTimeout(500);
  const a = await grab(page);
  await page.waitForTimeout(1000);
  const b = await grab(page);
  expect(a).toBe(b);
});

test('without webgl the poster shows and there are no uncaught errors', async ({ page }) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...rest: unknown[]) {
      if (type === 'webgl' || type === 'webgl2' || type === 'experimental-webgl') return null;
      return (original as (...a: unknown[]) => unknown).call(this, type, ...rest);
    } as typeof original;
  });
  const errors: string[] = [];
  const consoleErrors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') consoleErrors.push(m.text());
  });
  await page.goto('/es/');
  await expect(page.locator('img[data-intro-poster]')).toBeVisible({ timeout: 8000 });
  await expect(page.locator(CANVAS)).toBeHidden();
  await expect(page.locator(CANVAS)).not.toHaveAttribute('data-ready', 'true');
  await page.waitForTimeout(500);
  expect(errors).toEqual([]);
  expect(consoleErrors).toEqual([]);
});
