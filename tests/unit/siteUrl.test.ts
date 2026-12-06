import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { execSync } from 'node:child_process';
import { readFileSync, existsSync, rmSync } from 'node:fs';

const DOMAIN = 'https://ejemplo.dpdns.org';

describe('dominio configurable (PUBLIC_SITE_URL)', () => {
  afterAll(() => rmSync('dist-siteurl-test', { recursive: true, force: true }));
  beforeAll(() => {
    execSync('npx astro build --outDir dist-siteurl-test', {
      env: { ...process.env, PUBLIC_SITE_URL: DOMAIN },
      stdio: 'ignore',
    });
  }, 300_000);

  it('canonical, hreflang y OG usan el dominio', () => {
    const html = readFileSync('dist-siteurl-test/es/index.html', 'utf8');
    expect(html).toContain(`rel="canonical" href="${DOMAIN}/es/`);
    expect(html).toMatch(new RegExp(`hreflang="en"[^>]*href="${DOMAIN}/en/|href="${DOMAIN}/en/[^>]*hreflang="en"`));
    expect(html).toContain(`${DOMAIN}/placeholders/og/og.png`);
  });

  it('robots.txt apunta al sitemap del dominio', () => {
    const robots = readFileSync('dist-siteurl-test/robots.txt', 'utf8');
    expect(robots).toContain(`Sitemap: ${DOMAIN}/sitemap-index.xml`);
    expect(existsSync('dist-siteurl-test/sitemap-index.xml')).toBe(true);
  });
});
