// @ts-check
import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import sitemap from '@astrojs/sitemap';
import tailwindcss from '@tailwindcss/vite';

// https://astro.build/config
// Dominio via PUBLIC_SITE_URL (ver docs/DEPLOY.md); por defecto el placeholder de Pages.
export default defineConfig({
  site: process.env.PUBLIC_SITE_URL ?? 'https://stv-motions.pages.dev',
  i18n: {
    locales: ['es', 'en'],
    defaultLocale: 'es',
    routing: {
      prefixDefaultLocale: true
    }
  },
  output: 'static',
  integrations: [react(), sitemap()],
  vite: { plugins: [tailwindcss()] },
});