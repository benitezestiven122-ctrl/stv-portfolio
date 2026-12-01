# Task 4: Placeholders visuales coherentes con la estética

**File location:** `docs/superpowers/plans/2026-12-01-fase1-portafolio.md` - Task 4 section

## Objective
Generate placeholder images and assets that match the STV retro-futuristic aesthetic.

## Notes
- Can run in parallel with Tasks 2, 3, 5, 6
- Use `blueprint-studio:asset-generator` skill for image generation

## Files
- Create: `public/placeholders/**`
- Create: `scripts/placeholders/manifest.json`, `scripts/placeholders/fallback.mjs`, `scripts/placeholders/videos.mjs`
- Create: `tests/unit/placeholders.test.ts`

## Placeholder paths (consumed by withPlaceholder)
- `cards/<slug>.webp` ×6 (900×1200): object of discipline on CRT screen, ASCII/phosphor style
- `projects/<slug>-<n>.webp` ×24 (1600×1000, n=1..4) and `gallery/<slug>-<n>-<g>.webp` ×48 (g=1..2)
- `about/reel.mp4` (10s, 1920×1080, H.264, no audio) + `about/reel.webp` (poster)
- `og/og.png` (1200×630), `brand/favicon.svg`
- `models/<slug>.glb` NOT generated here (Task 8 uses primitives)

## Art direction for all images
"retrofuturistic machine, CRT monitor glow, scanlines, analog static, cables, cream and grey plastic housings, deep dark purple-black background #160a1a, blue screen light #449dd1 #78c0e0 #192bc2, accents of dark amaranth red #9c0d38, cinematic, voxel-ish detail, no text, no logos"

## Steps
1. Create test in `tests/unit/placeholders.test.ts` - verify manifest lists 81 keys and files exist with correct dimensions
2. Run vitest → FAIL
3. Generate assets using `blueprint-studio:asset-generator` skill:
   - Create "STV Retrofuturo" style
   - Generate CRT monitors, cards, covers, OG images
4. Create `videos.mjs` to generate `reel.mp4` with ffmpeg
5. Run vitest → PASS
6. Commit

## Report file
`.superpowers/sdd/task-4-report.md`