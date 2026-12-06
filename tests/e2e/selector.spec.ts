import { test, expect, type Page } from '@playwright/test';

const ROOT = 'section[data-section="disciplines"] [data-selector]';
const OPTION = `${ROOT} a[data-selector-option]`;

async function open(page: Page, query = '') {
  await page.goto(`/es/${query}`);
  await page.locator('section[data-section="disciplines"]').scrollIntoViewIfNeeded();
}

test('boots with text, then lists 4 options', async ({ page }) => {
  await open(page);
  await expect(page.locator(`${ROOT} [data-selector-boot]`)).toBeVisible();
  await expect(page.locator(`${ROOT} [data-selector-boot]`)).not.toBeEmpty();
  await expect(page.locator(OPTION)).toHaveCount(4, { timeout: 6000 });
  await expect(page.locator(`${ROOT} [data-selector-boot]`)).toBeHidden();
  await expect(page.locator(OPTION).first()).toHaveAttribute('href', '/es/motion/');
});

test('ArrowDown x1 + Enter goes to /es/vj/', async ({ page }) => {
  await open(page);
  await expect(page.locator(`${ROOT} [data-selector-boot]`)).toBeHidden({ timeout: 6000 });
  await page.locator(ROOT).focus();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await page.waitForURL('**/es/vj/');
});

test('highlighted option shows name, legend, stats and skills', async ({ page }) => {
  await open(page);
  await expect(page.locator(OPTION)).toHaveCount(4, { timeout: 6000 });
  const detail = page.locator(`${ROOT} [data-selector-detail]`);
  await expect(page.locator(`${OPTION}[aria-current="true"]`)).toHaveCount(1);
  await expect(detail).toContainText('Motion y audiovisual');
  await expect(detail).toContainText('Piezas en movimiento: 3D, 2D y motion graphics.');
  await expect(detail).toContainText('Blender');
  await expect(detail.locator('[data-selector-stat]').first()).toBeVisible();
  await expect(detail.locator('[data-selector-skill]')).toHaveCount(3);
  await page.locator(OPTION).nth(2).hover();
  await expect(detail).toContainText('Ilustración');
});

test('tapping an option at 390x844 navigates', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  await open(page);
  await expect(page.locator(OPTION)).toHaveCount(4, { timeout: 6000 });
  await page.locator(OPTION).nth(3).tap();
  await page.waitForURL('**/es/desarrollo/');
  await ctx.close();
});

test('tapping the lower half of an option at 390x844 navigates', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  await open(page);
  const opt = page.locator(OPTION).nth(3);
  await expect(page.locator(OPTION)).toHaveCount(4, { timeout: 6000 });
  await expect(opt).toBeVisible();
  await opt.scrollIntoViewIfNeeded();
  const box = (await opt.boundingBox())!;
  await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height - 6);
  await page.waitForURL('**/es/desarrollo/');
  await ctx.close();
});

test('invalid modelSrc shows the primitive with no console errors', async ({ page }) => {
  const errors: string[] = [];
  const consoleErrors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') consoleErrors.push(m.text());
  });
  await open(page, '?selectorModel=/nope/missing.glb');
  const stage = page.locator(`${ROOT} [data-selector-stage]`);
  await expect(stage).toHaveAttribute('data-source', 'primitive', { timeout: 8000 });
  await expect(stage).toHaveAttribute('data-ready', 'true');
  await page.waitForTimeout(500);
  expect(errors).toEqual([]);
  expect(consoleErrors.filter((m) => !m.includes('404'))).toEqual([]);
});

test('missing CMS model (placeholder) shows the primitive', async ({ page }) => {
  await open(page);
  const stage = page.locator(`${ROOT} [data-selector-stage]`);
  await expect(stage).toHaveAttribute('data-source', 'primitive', { timeout: 8000 });
});

test('without webgl the poster shows and there are no errors', async ({ page }) => {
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
  await open(page);
  await expect(page.locator(OPTION)).toHaveCount(4, { timeout: 6000 });
  await expect(page.locator(`${ROOT} img[data-selector-poster]`)).toBeVisible();
  await page.waitForTimeout(500);
  expect(errors).toEqual([]);
  expect(consoleErrors).toEqual([]);
});

test('context lost swaps to the poster without crashing', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await open(page);
  const stage = page.locator(`${ROOT} [data-selector-stage]`);
  await expect(stage).toHaveAttribute('data-ready', 'true', { timeout: 8000 });
  await page.evaluate(() => {
    const c = document.querySelector('canvas[data-selector-gl]') as HTMLCanvasElement;
    const gl = (c.getContext('webgl2') || c.getContext('webgl')) as WebGLRenderingContext;
    gl.getExtension('WEBGL_lose_context')!.loseContext();
  });
  await expect(page.locator(`${ROOT} img[data-selector-poster]`)).toBeVisible({ timeout: 4000 });
  await page.waitForTimeout(300);
  expect(errors).toEqual([]);
});

test('fixed contact CTA stays visible over the section', async ({ page }) => {
  await open(page);
  await expect(page.locator('[data-cta="contact"]').first()).toBeVisible();
});

test('context loss is sticky: ArrowDown keeps the poster', async ({ page }) => {
  await open(page);
  const stage = page.locator(`${ROOT} [data-selector-stage]`);
  await expect(stage).toHaveAttribute('data-ready', 'true', { timeout: 8000 });
  await page.evaluate(() => {
    const c = document.querySelector('canvas[data-selector-gl]') as HTMLCanvasElement;
    const gl = (c.getContext('webgl2') || c.getContext('webgl')) as WebGLRenderingContext;
    gl.getExtension('WEBGL_lose_context')!.loseContext();
  });
  const poster = page.locator(`${ROOT} img[data-selector-poster]`);
  await expect(poster).toBeVisible({ timeout: 4000 });
  await page.locator(ROOT).focus();
  await page.keyboard.press('ArrowDown');
  await page.waitForTimeout(500);
  await expect(poster).toHaveCSS('display', 'block');
  await expect(page.locator(`${ROOT} [data-selector-stage] table`)).toBeHidden();
});

test('renderer is released off-screen and recreated on return', async ({ page }) => {
  await open(page);
  const stage = page.locator(`${ROOT} [data-selector-stage]`);
  const gl = page.locator('canvas[data-selector-gl]');
  await expect(stage).toHaveAttribute('data-ready', 'true', { timeout: 8000 });
  await expect(gl).toHaveCount(1);
  await page.locator(ROOT).focus();
  await page.keyboard.press('ArrowDown');
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await expect(gl).toHaveCount(0, { timeout: 4000 });
  await expect(page.locator(`${ROOT} [data-selector-stage] table`)).toHaveCount(0);
  await page.locator('section[data-section="disciplines"]').scrollIntoViewIfNeeded();
  await expect(gl).toHaveCount(1, { timeout: 4000 });
  await expect(stage).toHaveAttribute('data-ready', 'true');
  await expect(page.locator(`${ROOT} [data-selector-stage] table`)).toBeVisible();
});

test('enlaces de disciplina existen en el HTML sin JS', async ({ browser }) => {
  const ctx = await browser.newContext({ javaScriptEnabled: false });
  const page = await ctx.newPage();
  await page.goto('/es/');
  expect(await page.locator('a[href="/es/motion/"]').count()).toBeGreaterThan(0);
  expect(await page.locator('a[data-selector-option]').count()).toBe(4);
  await ctx.close();
});
