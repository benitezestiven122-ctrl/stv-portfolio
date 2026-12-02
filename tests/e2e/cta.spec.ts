import { test, expect } from '@playwright/test';

const viewports = [
  { name: 'desktop', width: 1440, height: 900, mobile: false },
  { name: 'mobile', width: 390, height: 844, mobile: true }
];

for (const vp of viewports) {
  test(`CTA de contacto visible y sin tapar en cada seccion (${vp.name})`, async ({ page }) => {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await page.goto('/es/');
    const sections = page.locator('section[data-section]');
    const count = await sections.count();
    expect(count).toBeGreaterThan(0);
    const cta = page.locator('[data-cta="contact"]');

    for (let i = 0; i < count; i++) {
      const section = sections.nth(i);
      await section.scrollIntoViewIfNeeded();
      // the section really is on screen (CTA is fixed, so this proves the scroll happened)
      await expect(section).toBeInViewport();
      await expect(cta).toBeVisible();
      await expect(cta).toBeInViewport();

      // bar is position:fixed
      const position = await cta.evaluate(
        (el) => getComputedStyle(el.closest('.stv-cta-bar')!).position
      );
      expect(position, `section ${i}: bar position`).toBe('fixed');

      // CTA is not covered: topmost element at its center is the CTA or a descendant
      const topmostIsCta = await cta.evaluate((el) => {
        const r = el.getBoundingClientRect();
        const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        return !!hit && (hit === el || el.contains(hit));
      });
      expect(topmostIsCta, `section ${i}: CTA covered`).toBe(true);
    }

    if (vp.mobile) {
      const insideBar = await cta.evaluate((el) => !!el.closest('.stv-cta-bar'));
      expect(insideBar).toBe(true);
      const box = await cta.boundingBox();
      expect(box).not.toBeNull();
      // bottom bar: sits in the lower part of the viewport, spanning the width
      expect(box!.y + box!.height).toBeGreaterThan(vp.height - 100);
      expect(box!.width).toBeGreaterThan(vp.width * 0.8);
    }
  });
}
