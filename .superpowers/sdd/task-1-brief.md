# Task 1: Scaffold, tokens y fuentes

**File location:** `docs/superpowers/plans/2026-12-01-fase1-portafolio.md` - Task 1 section

## Objective
Create the Astro 5 project scaffold with Tailwind CSS v4, i18n configured, Sarpanch font converted to WOFF2, CSS color tokens, and base layout with failing smoke test.

## Steps to implement

### Step 1: Create Astro project
- Run: `npm create astro@latest . -- --template minimal --typescript strict` (in empty PORTFOLIO2027)
- Install: `@astrojs/react`, `@tailwindcss/vite`, `three`, `@types/three`, `motion`, `vitest`, `@playwright/test`
- Configure i18n in `astro.config.mjs`:
  ```js
  i18n: { locales: ['es','en'], defaultLocale: 'es', routing: { prefixDefaultLocale: true } }
  output: 'static'
  ```

### Step 2: Create failing smoke test
Create `tests/e2e/smoke.spec.ts` with:
```ts
test('raíz redirige a /es/ y usa la fuente display', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveURL(/\/es\/$/);
  const ff = await page.locator('h1').evaluate(e => getComputedStyle(e).fontFamily);
  expect(ff).toContain('Sarpanch');
});
```

### Step 3: Run test - should FAIL
- `npx playwright test smoke` → FAIL

### Step 4: Implementation
- Convert TTF to WOFF2: `npx ttf2woff2 Stv Motions insumos/Sarpanch/*.ttf` → `public/fonts/`
- Create `src/styles/global.css` with:
  - `@font-face` for Sarpanch
  - `@theme` with color tokens: `--stv-sky (#78c0e0)`, `--stv-bell (#449dd1)`, `--stv-persian (#192bc2)`, `--stv-coffee (#160a1a)`, `--stv-amaranth (#9c0d38)`
  - `font-display: sans-serif` fallback
- Create `src/layouts/Base.astro`:
  - Background: coffee (#160a1a)
  - Typography: Sarpanch for headings
  - Props: `{ locale: Locale; title: string }`
- Create `src/lib/shared.ts`:
  - `export type Locale = 'es'|'en'`
  - `export type Quality = 'high'|'low'|'reduced'`
- Create `src/pages/index.astro` that redirects to `/es/`
- Create `src/pages/[locale]/index.astro` with placeholder `<h1>STV Motions</h1>`

### Step 5: Run test - should PASS
- `npx playwright test smoke`

### Step 6: Commit
- Message: `chore: scaffold astro + tailwind + i18n + sarpanch`

## Files to create
- `package.json` (existing from create astro)
- `astro.config.mjs` (modified)
- `tsconfig.json` (existing)
- `vitest.config.ts` (new)
- `playwright.config.ts` (new)
- `src/lib/shared.ts`
- `src/layouts/Base.astro`
- `src/styles/global.css`
- `src/pages/index.astro`
- `src/pages/[locale]/index.astro`
- `public/fonts/sarpanch-*.woff2`
- `tests/e2e/smoke.spec.ts`

## Brand assets reference
- Logo: `Stv Motions insumos/logotipo.png`
- Font: `Stv Motions insumos/Sarpanch/*.ttf`
- Palette colors: #78c0e0, #449dd1, #192bc2, #160a1a, #9c0d38

## Report file
`.superpowers/sdd/task-1-report.md`