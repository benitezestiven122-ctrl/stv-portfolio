# Task 5: Shell: navbar, CTA persistente y sistema de secciones

**File location:** `docs/superpowers/plans/2026-12-01-fase1-portafolio.md` - Task 5 section

## Objective
Create the persistent shell components: Navbar, Contact CTA, Locale Switch, and quality detection system.

## Files
- Create: `src/components/shell/Navbar.astro`, `src/components/shell/ContactCta.astro`, `src/components/shell/LocaleSwitch.astro`, `src/lib/useActive.ts`, `src/lib/quality.ts`, `tests/unit/quality.test.ts`, `tests/e2e/cta.spec.ts`

## Interfaces
- Produces:
  - `detectQuality(env: { reducedMotion: boolean; coarsePointer: boolean; width: number; deviceMemory?: number }): Quality`
  - `useActive(ref: RefObject<Element>, margin?: string): boolean` (React hook, port from `heatwave.tsx`)
  - CTA: `<a data-cta="contact" href="#contacto">` or `/<locale>/#contacto` for project details

## Tests
```ts
expect(detectQuality({reducedMotion:true,coarsePointer:false,width:1920})).toBe('reduced');
expect(detectQuality({reducedMotion:false,coarsePointer:true,width:390})).toBe('low');
expect(detectQuality({reducedMotion:false,coarsePointer:false,width:1440,deviceMemory:2})).toBe('low');
expect(detectQuality({reducedMotion:false,coarsePointer:false,width:1440,deviceMemory:8})).toBe('high');
```

e2e: on desktop and mobile, scroll to each `section[data-section]`, verify `[data-cta="contact"]` visible in viewport; on mobile, in fixed bottom bar.

## Steps
1. Create test file with above tests
2. Run vitest → FAIL
3. Implement:
   - Navbar based on `heatwave.tsx` (beveled panel, numbered links 01-04, mobile menu with Escape), without Play button, with ContactCta
   - ContactCta component
   - LocaleSwitch component
   - Quality detection function
   - useActive hook
4. Run vitest → PASS
5. Commit

## Report file
`.superpowers/sdd/task-5-report.md`