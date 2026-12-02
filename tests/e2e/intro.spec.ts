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

type Box = { x: number; y: number; w: number; h: number };
type IntroDebug = {
  done: Promise<void>;
  titleBounds(): { logo: Box | null; title: Box | null };
  chairOnScreen(): { visible: boolean; x: number; y: number };
  cablesInView(): number;
  quality: string;
};

const VIEWPORTS = [
  { name: 'mobile', width: 390, height: 844, shot: 'tests/e2e/__screens__/intro-mobile.png' },
  { name: 'desktop', width: 1440, height: 900, shot: 'tests/e2e/__screens__/intro-desktop.png' },
];

for (const vp of VIEWPORTS) {
  test.describe(`composition at ${vp.width}x${vp.height}`, () => {
    test.use({ viewport: { width: vp.width, height: vp.height } });

    test(`title, logo, chair and cables fit the frame (${vp.name})`, async ({ page }, info) => {
      test.skip(info.project.name !== 'chromium', 'viewport is fixed per test; one project is enough');
      test.setTimeout(60_000);
      await page.goto('/es/?introDebug');
      await expect(page.locator(CANVAS)).toHaveAttribute('data-ready', 'true', { timeout: 8000 });
      await page.waitForFunction(() => !!(window as unknown as { __intro?: IntroDebug }).__intro);
      await page.evaluate(() => (window as unknown as { __intro: IntroDebug }).__intro.done);
      const r = await page.evaluate(() => {
        const d = (window as unknown as { __intro: IntroDebug }).__intro;
        const c = document.querySelector('canvas[data-scene="intro"]') as HTMLCanvasElement;
        return { ...d.titleBounds(), chair: d.chairOnScreen(), cables: d.cablesInView(), quality: d.quality, w: c.clientWidth, h: c.clientHeight };
      });
      expect(r.title, 'title rendered').not.toBeNull();
      expect(r.logo, 'logo rendered').not.toBeNull();
      const t = r.title!;
      const l = r.logo!;
      // The whole word sits inside the canvas.
      expect(t.x).toBeGreaterThanOrEqual(0);
      expect(t.y).toBeGreaterThanOrEqual(0);
      expect(t.x + t.w).toBeLessThanOrEqual(r.w);
      expect(t.y + t.h).toBeLessThanOrEqual(r.h);
      // Logo is big and above the word.
      expect(l.w).toBeGreaterThanOrEqual(0.6 * t.w);
      expect(l.y + l.h).toBeLessThanOrEqual(t.y + t.h * 0.25);
      expect(l.y).toBeGreaterThanOrEqual(0);
      // The chair is on screen, in the lower third.
      expect(r.chair.visible).toBe(true);
      expect(r.chair.y).toBeGreaterThan(r.h * (2 / 3));
      expect(r.chair.y).toBeLessThan(r.h);
      // Cable chaos crosses the frame (low quality on the phone too).
      expect(r.cables).toBeGreaterThanOrEqual(15);
      mkdirSync('tests/e2e/__screens__', { recursive: true });
      await page.locator(CANVAS).screenshot({ path: vp.shot });
    });
  });
}
