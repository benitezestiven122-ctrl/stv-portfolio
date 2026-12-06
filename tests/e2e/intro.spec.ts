import { test, expect, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';

const CANVAS = 'canvas[data-scene="intro"]';
/** Cold start under 4 parallel workers (preview server + WebGL) can exceed 8s; budget is for load, not perf. */
const READY_MS = 25_000;

async function ready(page: Page) {
  await page.goto('/es/');
  await expect(page.locator(CANVAS)).toHaveAttribute('data-ready', 'true', { timeout: READY_MS });
}

/** Wait for n rendered frames (rAF ticks) instead of wall-clock time. */
async function frames(page: Page, n: number) {
  await page.evaluate(
    (count) =>
      new Promise<void>((resolve) => {
        let i = 0;
        const tick = () => (++i >= count ? resolve() : requestAnimationFrame(tick));
        requestAnimationFrame(tick);
      }),
    n,
  );
}

/** Jump to the end state of the travelling (deterministic under CPU/GPU load) and let frames render. */
async function skipToEnd(page: Page) {
  await page.waitForFunction(() => !!(window as unknown as { __intro?: unknown }).__intro);
  await page.evaluate(async () => {
    const d = (window as unknown as { __intro: { skip(): void; done: Promise<void> } }).__intro;
    d.skip();
    await d.done;
  });
  await frames(page, 3);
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

test('intro canvas gets ready within the load budget', async ({ page }) => {
  await ready(page);
});

test('intro canvas has pixel variance', async ({ page }) => {
  // The element screenshot of a full-viewport WebGL canvas is slow under software GL (~25s with 3 workers).
  test.setTimeout(60_000);
  await page.goto('/es/?introDebug');
  await expect(page.locator(CANVAS)).toHaveAttribute('data-ready', 'true', { timeout: READY_MS });
  await skipToEnd(page);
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
  mkdirSync('test-results/screens', { recursive: true });
  await page.locator(CANVAS).screenshot({ path: 'test-results/screens/intro.png' });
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
  await expect(page.locator('img[data-intro-poster]')).toBeVisible({ timeout: READY_MS });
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
  follow(): { x: number; y: number };
  quality: string;
};

const VIEWPORTS = [
  { name: 'mobile', width: 390, height: 844, shot: 'test-results/screens/intro-mobile.png' },
  { name: 'desktop', width: 1440, height: 900, shot: 'test-results/screens/intro-desktop.png' },
];

for (const vp of VIEWPORTS) {
  test.describe(`composition at ${vp.width}x${vp.height}`, () => {
    test.use({ viewport: { width: vp.width, height: vp.height } });

    test(`title, logo, chair and cables fit the frame (${vp.name})`, async ({ page }, info) => {
      test.skip(info.project.name !== 'chromium', 'viewport is fixed per test; one project is enough');
      test.setTimeout(60_000);
      await page.goto('/es/?introDebug');
      await expect(page.locator(CANVAS)).toHaveAttribute('data-ready', 'true', { timeout: READY_MS });
      await skipToEnd(page);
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
      expect(l.y + l.h).toBeLessThanOrEqual(t.y + 1);
      expect(l.y).toBeGreaterThanOrEqual(0);
      // The chair is on screen, in the lower third.
      expect(r.chair.visible).toBe(true);
      expect(r.chair.y).toBeGreaterThan(r.h * (2 / 3));
      expect(r.chair.y).toBeLessThan(r.h);
      // Cable chaos crosses the frame (low quality on the phone too).
      expect(r.cables).toBeGreaterThanOrEqual(15);
      mkdirSync('test-results/screens', { recursive: true });
      await page.locator(CANVAS).screenshot({ path: vp.shot });
    });

    test(`pointer follow keeps the title inside the canvas (${vp.name})`, async ({ page }, info) => {
      test.skip(info.project.name !== 'chromium', 'viewport is fixed per test; one project is enough');
      test.setTimeout(60_000);
      await page.goto('/es/?introDebug');
      await expect(page.locator(CANVAS)).toHaveAttribute('data-ready', 'true', { timeout: READY_MS });
      await skipToEnd(page);

      const settle = (target: number) =>
        page.waitForFunction((t) => Math.abs((window as unknown as { __intro: IntroDebug }).__intro.follow().x - t) < 0.02, target);
      const assertInside = async (label: string) => {
        const r = await page.evaluate(() => {
          const c = document.querySelector('canvas[data-scene="intro"]') as HTMLCanvasElement;
          return { ...(window as unknown as { __intro: IntroDebug }).__intro.titleBounds(), w: c.clientWidth, h: c.clientHeight };
        });
        for (const b of [r.title!, r.logo!]) {
          expect(b.x, label).toBeGreaterThanOrEqual(0);
          expect(b.y, label).toBeGreaterThanOrEqual(0);
          expect(b.x + b.w, label).toBeLessThanOrEqual(r.w);
          expect(b.y + b.h, label).toBeLessThanOrEqual(r.h);
        }
      };

      const mid = vp.height / 2;
      for (const [x, label] of [[0, 'mouse far left'], [vp.width - 1, 'mouse far right']] as const) {
        await page.mouse.move(x, mid, { steps: 4 });
        await settle((x / vp.width) * 2 - 1);
        await assertInside(label);
      }
      // Corners too (vertical follow).
      for (const [x, y, label] of [[0, 0, 'top-left'], [vp.width - 1, vp.height - 1, 'bottom-right']] as const) {
        await page.mouse.move(x, y, { steps: 4 });
        await settle((x / vp.width) * 2 - 1);
        await assertInside(label);
      }
      if (vp.name === 'mobile') {
        // Touch drag: same pointermove path, pointerType touch, ending at each edge.
        for (const [x, label] of [[0, 'touch drag to left edge'], [vp.width - 1, 'touch drag to right edge']] as const) {
          await page.evaluate(
            ({ x, y, w }) => {
              for (let i = 0; i <= 6; i++) {
                const cx = w / 2 + ((x - w / 2) * i) / 6;
                window.dispatchEvent(new PointerEvent('pointermove', { clientX: cx, clientY: y, pointerType: 'touch', bubbles: true }));
              }
            },
            { x, y: mid, w: vp.width },
          );
          await settle((x / vp.width) * 2 - 1);
          await assertInside(label);
        }
      }
    });
  });
}

test('natural travelling ends on its own (no skip), even under load', async ({ page }, info) => {
  test.skip(info.project.name !== 'chromium', 'one project is enough');
  test.setTimeout(120_000);
  await page.goto('/es/?introDebug');
  await expect(page.locator(CANVAS)).toHaveAttribute('data-ready', 'true', { timeout: READY_MS });
  await page.waitForFunction(() => (window as unknown as { __intro?: { isDone(): boolean } }).__intro?.isDone() === true, undefined, { timeout: 90_000 });
});

test('?fps: overlay shows fps + quality, in its own chunk', async ({ page }) => {
  await page.goto('/es/?fps');
  const o = page.locator('[data-fps-overlay]');
  await expect(o).toHaveText(/\d+ fps · (high|low|reduced)/, { timeout: READY_MS });
  await expect(o).toHaveAttribute('aria-hidden', 'true');
});

test('no ?fps: overlay chunk never requested', async ({ page }) => {
  const reqs: string[] = [];
  page.on('request', (r) => reqs.push(r.url()));
  await page.goto('/es/');
  await expect(page.locator(CANVAS)).toHaveAttribute('data-ready', 'true', { timeout: READY_MS });
  expect(reqs.filter((u) => /fpsOverlay/i.test(u))).toEqual([]);
  await expect(page.locator('[data-fps-overlay]')).toHaveCount(0);
});

test.describe('keyword', () => {
test.use({ viewport: { width: 1440, height: 900 } });
test('keyword interruption renders on the monitors (forced)', async ({ page }, info) => {
  test.skip(info.project.name !== 'chromium', 'viewport is fixed; one project is enough');
  test.setTimeout(60_000);
  await page.goto('/es/?introDebug');
  await expect(page.locator(CANVAS)).toHaveAttribute('data-ready', 'true', { timeout: READY_MS });
  await skipToEnd(page);
  const r = await page.evaluate(() =>
    (window as unknown as { __intro: { forceKeyword(w: number, c: number): { count: number; rects: { x: number; y: number; w: number; h: number }[] } } }).__intro.forceKeyword(6, 1),
  );
  expect(r.count).toBeGreaterThan(0);
  await frames(page, 4);
  // Brightest pixel inside the forced screens: scanline-modulated pixels are dimmer, the peak must be #78c0e0.
  const peak = await page.evaluate(
    (rects) =>
      new Promise<number[]>((resolve) => {
        requestAnimationFrame(() => {
          const c = document.querySelector('canvas[data-scene="intro"]') as HTMLCanvasElement;
          const o = document.createElement('canvas');
          o.width = c.width;
          o.height = c.height;
          const g = o.getContext('2d')!;
          g.drawImage(c, 0, 0);
          const k = c.width / c.clientWidth;
          let best = [0, 0, 0];
          let bl = -1;
          for (const q of rects) {
            const d = g.getImageData(Math.max(0, Math.floor(q.x * k)), Math.max(0, Math.floor(q.y * k)), Math.max(1, Math.ceil(q.w * k)), Math.max(1, Math.ceil(q.h * k))).data;
            for (let i = 0; i < d.length; i += 4) {
              if (!(d[i + 2] >= d[i + 1] && d[i + 1] > d[i] + 40 && d[i + 2] > 120)) continue; // cool, sky-blue-ish pixels only
              const l = 0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2];
              if (l > bl) { bl = l; best = [d[i], d[i + 1], d[i + 2]]; }
            }
          }
          resolve(best);
        });
      }),
    r.rects,
  );
  // Cropped view of the forced screens, for eyeballing legibility.
  const x0 = Math.min(...r.rects.map((q) => q.x)) - 100;
  const y0 = Math.min(...r.rects.map((q) => q.y)) - 100;
  const x1 = Math.max(...r.rects.map((q) => q.x + q.w)) + 100;
  const y1 = Math.max(...r.rects.map((q) => q.y + q.h)) + 100;
  const box = (await page.locator(CANVAS).boundingBox())!;
  mkdirSync('test-results/screens', { recursive: true });
  await page.screenshot({
    path: 'test-results/screens/intro-keyword.png',
    clip: { x: box.x + Math.max(0, x0), y: box.y + Math.max(0, y0), width: Math.min(box.width, x1) - Math.max(0, x0), height: Math.min(box.height, y1) - Math.max(0, y0) },
  });
  info.annotations.push({ type: 'keyword-peak', description: peak.join(',') });
  const target = [0x78, 0xc0, 0xe0];
  for (let i = 0; i < 3; i++) expect(Math.abs(peak[i] - target[i]), 'peak ' + peak.join(',')).toBeLessThanOrEqual(28);
});
});

const HOOK = {
  es: 'Creativo multidisciplinario. Combino software y técnicas análogas para crear productos, servicios y experiencias únicas, a la medida y de calidad profesional.',
  en: 'Multidisciplinary creative. I combine software and analog techniques to create unique products, services and experiences — tailored and professional-grade.',
} as const;

const overlaps = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

for (const vp of VIEWPORTS) {
  for (const loc of ['es', 'en'] as const) {
    test.describe(`hook at ${vp.width}x${vp.height} (${loc})`, () => {
      test.use({ viewport: { width: vp.width, height: vp.height } });

      test(`h1 hook is visible on first paint, full text, clear of CTA and title (${vp.name}, ${loc})`, async ({ page }, info) => {
        test.skip(info.project.name !== 'chromium', 'viewport is fixed per test; one project is enough');
        test.setTimeout(60_000);
        await page.goto(`/${loc}/?introDebug`, { waitUntil: 'domcontentloaded' });
        const h1 = page.locator('h1');
        await expect(h1).toHaveCount(1);
        // First frame: the h1 is in the server HTML (no JS/canvas needed) and visible at domcontentloaded.
        // (data-ready can already be true under load by the time goto resolves, so it is not asserted here.)
        const html = await (await page.request.get(`/${loc}/`)).text();
        expect(html).toContain('<h1');
        expect(html).toContain(HOOK[loc].split('. ')[0]);
        const visible = await page.evaluate(() =>
          (document.querySelector('h1') as HTMLElement).checkVisibility({ checkOpacity: false, checkVisibilityCSS: true }),
        );
        expect(visible).toBe(true);
        await expect(h1).toBeVisible();
        await expect(h1).toHaveText(HOOK[loc]);

        await expect(page.locator(CANVAS)).toHaveAttribute('data-ready', 'true', { timeout: READY_MS });
        await skipToEnd(page);
        const r = await page.evaluate(() => {
          const rect = (el: Element | null) => {
            if (!el) return null;
            const b = el.getBoundingClientRect();
            return { x: b.x, y: b.y, w: b.width, h: b.height };
          };
          const d = (window as unknown as { __intro: IntroDebug }).__intro;
          const c = document.querySelector('canvas[data-scene="intro"]') as HTMLCanvasElement;
          const cr = c.getBoundingClientRect();
          const tb = d.titleBounds();
          const off = (b: Box | null) => (b ? { x: b.x + cr.x, y: b.y + cr.y, w: b.w, h: b.h } : null);
          return {
            h1: rect(document.querySelector('h1')),
            title: off(tb.title),
            logo: off(tb.logo),
            cta: rect(document.querySelector('[data-cta="contact"]')),
          };
        });
        expect(r.h1).not.toBeNull();
        expect(r.cta).not.toBeNull();
        expect(r.title).not.toBeNull();
        const h = r.h1!;
        expect(h.x).toBeGreaterThanOrEqual(0);
        expect(h.x + h.w).toBeLessThanOrEqual(vp.width);
        expect(overlaps(h, r.cta!), 'hook vs CTA').toBe(false);
        expect(overlaps(h, r.title!), 'hook vs MOTIONS title').toBe(false);
        mkdirSync('test-results/screens', { recursive: true });
        await page.screenshot({ path: `test-results/screens/hook-${vp.name}-${loc}.png` });
      });
    });
  }
}
