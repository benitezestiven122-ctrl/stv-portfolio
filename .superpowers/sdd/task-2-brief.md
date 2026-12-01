# Task 2: i18n de UI

**File location:** `docs/superpowers/plans/2026-12-01-fase1-portafolio.md` - Task 2 section

## Objective
Create i18n utility functions for UI translations and locale path switching.

## Files
- Create: `src/i18n/ui.ts`, `tests/unit/i18n.test.ts`

## Interfaces
- Consumes: `Locale` from `src/lib/shared.ts` (Task 1)
- Produces:
  - `t(locale: Locale, key: UiKey): string`
  - `altLocalePath(path: string, to: Locale): string`

## Tests
```ts
expect(t('es','cta.contact')).toBe('Contáctame');
expect(t('en','cta.contact')).toBe('Contact me');
expect(altLocalePath('/es/3d/proyecto-1','en')).toBe('/en/3d/proyecto-1');
expect(altLocalePath('/en/','es')).toBe('/es/');
```

## Keys
- `cta.contact`, `nav.intro`, `nav.about`, `nav.disciplines`, `nav.contact`
- `selector.boot`, `selector.hint`, `contact.send`, `contact.ok`, `contact.error`, `contact.mailto`
- `project.back`

## Steps
1. Create test file with above tests
2. Run vitest → FAIL
3. Implement translation map and functions
4. Run vitest → PASS
5. Commit

## Report file
`.superpowers/sdd/task-2-report.md`