# Task 7 report: intro estacion VJ procedural

Kept from the earlier WIP after audit: station/cables.ts, tests/unit/station.test.ts, title/sdfGlyph.ts and its unit test, screens/crtMaterial.ts, channels.glsl.ts, aquarium.glsl.ts, title/letters.ts, and createIntro.ts (with fixes). The earlier agent died before Intro.tsx existed.

Changed or added: Intro.tsx (new island, poster img shown until the scene is live or when WebGL fails or context is lost); index.astro mounts the island in the intro section; createIntro.ts got a function-scoped sync loop, an onLost callback, and adaptive render resolution; letters.ts raymarch steps reduced from 80 to 64; tests/e2e/intro.spec.ts rewritten (ready under 8 s, pixel variance plus screenshot to tests/e2e/__screens__/intro.png, reduced-motion equality, no-WebGL poster with no page errors via a getContext stub). The probe spec used for profiling was deleted.

Performance finding: in headless Chromium (software or weak GPU) the scene ran at 3 to 5 FPS at 1280x720, which starved the main thread and broke cta.spec.ts and the screenshot test. Profiling showed it is fill-rate bound (pixel ratio 0.5 gave 18 FPS; bloom and letter removal helped little). Fix: adaptive resolution scaling. When the smoothed frame time exceeds 40 ms, the drawing buffer scale is reduced by 0.7x per step down to 0.4 of the base ratio.

Test evidence: vitest 6 files passed, 38 tests passed, 1 skipped (canvas-dependent glyph test, as the brief allows). Build completes (3 pages). Playwright 7 of 7 passed, including cta desktop and mobile.

Deviations and concerns: the parallax init and memcheck step (mount/unmount 3 times) was not run because the spector MCP failed to connect, so disposal leak checking is unverified beyond code review. Plan Step 4 is left unchecked for that reason. Visual quality on a real GPU was not inspected beyond the headless screenshot.

## Fix round 1

Three review findings addressed.

Finding 1 (no-WebGL fallback). Intro.tsx now probes WebGL (webgl2, then webgl) before calling createIntro. When no context can be created, the component never builds the renderer, the canvas stays `visibility: hidden` and the poster image stays visible. The e2e test "without webgl the poster shows..." now also asserts the canvas is hidden, `data-ready` is not `true`, and that there are zero `pageerror` events and zero console messages of type `error`.

Finding 2 (disposal proof). The spector MCP was down and was not used. Added tests/unit/introDispose.test.ts, which uses a fake renderer that tracks `info.memory` geometries and textures through their `dispose` events. It shows dispose() is called on geometries, materials, textures, InstancedMesh, every post-processing pass, the composer and the renderer (plus forceContextLoss), that dispose is idempotent, and that `info.memory` returns to 0 geometries / 0 textures after three mount/dispose cycles with identical peaks. createIntro.ts now also disposes InstancedMesh instance buffers. Limitation: the renderer is a fake, so this proves the disposal calls and bookkeeping, not real GPU memory.

Finding 3 (active prop). createIntro takes an `active` option (default true) and keeps an `active` flag; the loop only runs when active and the tab is visible, and `setActive` / visibilitychange both go through the same sync. Intro.tsx passes the current `active` value at creation and calls `setActive(activeRef.current)` after creation instead of a hard-coded true. Reduced quality still renders one static frame and never starts the loop. Tests: introDispose.test.ts (activity gating, reduced stays static) and the new tests/unit/introActive.test.tsx (Intro passes active:false, does not call setActive(true), forwards later changes). The component test sets `globalThis.React` because the source relies on the Astro JSX transform.

Commands run:
- `npx vitest run tests/unit/introDispose.test.ts tests/unit/introActive.test.tsx`: pass (10 tests).
- `npx vitest run`: pass, 8 files, 48 passed, 1 skipped.
- `npm run build`: pass.
- `npx playwright test tests/e2e/intro.spec.ts`: pass, 4 of 4.
