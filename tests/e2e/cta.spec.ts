import { test, expect } from '@playwright/test';

const viewports = [
  { name: 'desktop', width: 1440, height: 900, mobile: false },
  { name: 'mobile', width: 390, height: 844, mobile: true }
];

for (const vp of viewports) {
  test(`CTA de contacto visible en cada seccion (${vp.name})`, async ({ page }) => {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await page.goto('/es/');
    const sections = page.locator('section[data-section]');
    const count = await sections.count();
    expect(count).toBeGreaterThan(0);

    for (let i = 0; i < count; i++) {
      await sections.nth(i).scrollIntoViewIfNeeded();
      const cta = page.locator('[data-cta="contact"]');
      await expect(cta).toBeVisible();
      await expect(cta).toBeInViewport();
    }

    if (vp.mobile) {
      const box = await page.locator('[data-cta="contact"]').boundingBox();
      expect(box).not.toBeNull();
      // bottom bar: sits in the lower part of the viewport, spanning the width
      expect(box!.y + box!.height).toBeGreaterThan(vp.height - 100);
      expect(box!.width).toBeGreaterThan(vp.width * 0.8);
    }
  });
}
