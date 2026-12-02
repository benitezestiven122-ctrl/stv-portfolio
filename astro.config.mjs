// @ts-check
import { defineConfig } from 'astro/config';
import react from '@astrojs/react';

// https://astro.build/config
// Placeholder URL; change to the real domain (see docs/DEPLOY.md).
export default defineConfig({
  site: 'https://stv-motions.pages.dev',
  i18n: {
    locales: ['es', 'en'],
    defaultLocale: 'es',
    routing: {
      prefixDefaultLocale: true
    }
  },
  output: 'static',
  integrations: [react()],
});