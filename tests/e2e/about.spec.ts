import { test, expect, type Page } from '@playwright/test';

const SECTION = 'section[data-section="about"]';
const MEDIA = `${SECTION} [data-about-media]`;
const TEXT = `${SECTION} [data-about-text]`;

async function widthRatio(page: Page) {
  return page.evaluate((sel) => {
    const el = document.querySelector(sel) as HTMLElement;
    return el.getBoundingClientRect().width / window.innerWidth;
  }, MEDIA);
}

async function scrollSection(page: Page, progress: number) {
  await page.evaluate(([sel, p]) => {
    const s = document.querySelector(sel as string) as HTMLElement;
    const top = s.getBoundingClientRect().top + window.scrollY;
    window.scrollTo(0, top + (s.offsetHeight - window.innerHeight) * (p as number));
  }, [SECTION, progress] as const);
}

test('media grows from <=40% to >=95% of viewport, then text appears', async ({ page }) => {
  await page.goto('/es/');
  await page.locator(MEDIA).waitFor({ state: 'attached' });
  await scrollSection(page, 0);
  await page.waitForTimeout(300);
  expect(await widthRatio(page)).toBeLessThanOrEqual(0.4);
  await expect(page.locator(TEXT)).toHaveCSS('opacity', '0');
  await scrollSection(page, 1);
  await expect.poll(() => widthRatio(page)).toBeGreaterThanOrEqual(0.95);
  await expect(page.locator(TEXT)).toHaveCSS('opacity', '1');
});

test('reduced motion: shown expanded, text visible, no animation needed', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/es/');
  // The island may swap its DOM while hydrating; retry the scroll instead of failing on a detached node.
  await expect(async () => { await page.locator(MEDIA).scrollIntoViewIfNeeded({ timeout: 2000 }); }).toPass();
  await expect.poll(() => widthRatio(page)).toBeGreaterThanOrEqual(0.95);
  await expect(page.locator(TEXT)).toHaveCSS('opacity', '1');
  const h = await page.locator(SECTION).evaluate((s) => (s as HTMLElement).offsetHeight / window.innerHeight);
  expect(h).toBeLessThan(2);
});

test('video media is muted, looping and inline', async ({ page }) => {
  await page.goto('/es/');
  const v = page.locator(`${MEDIA} video`);
  await expect(v).toHaveAttribute('loop', '');
  await expect(v).toHaveJSProperty('muted', true);
  await expect(v).toHaveAttribute('playsinline', '');
});

test('sticky: media stays in viewport mid-scroll; no horizontal overflow at full expansion', async ({ page }) => {
  await page.goto('/es/');
  await page.locator(MEDIA).waitFor({ state: 'attached' });
  await scrollSection(page, 0.5);
  await page.waitForTimeout(300);
  const top = await page.locator(MEDIA).evaluate((el) => el.getBoundingClientRect().top);
  const ih = await page.evaluate(() => window.innerHeight);
  expect(top).toBeGreaterThanOrEqual(0);
  expect(top).toBeLessThan(ih);
  await scrollSection(page, 1);
  await expect.poll(() => widthRatio(page)).toBeGreaterThanOrEqual(0.95);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test('reduced motion: video has no autoplay/loop and shows controls', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/es/');
  // The island may swap its DOM while hydrating; retry the scroll instead of failing on a detached node.
  await expect(async () => { await page.locator(MEDIA).scrollIntoViewIfNeeded({ timeout: 2000 }); }).toPass();
  const v = page.locator(`${MEDIA} video`);
  await expect(v).toHaveAttribute('controls', '');
  expect(await v.getAttribute('autoplay')).toBeNull();
  expect(await v.getAttribute('loop')).toBeNull();
});
