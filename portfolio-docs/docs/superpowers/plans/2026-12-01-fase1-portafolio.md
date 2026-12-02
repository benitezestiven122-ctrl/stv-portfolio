# Portafolio STV Motions — Fase 1 (lanzable) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Sitio Astro bilingüe y desplegable con intro 3D de estación VJ procedural, presentación con scroll, selector CRT/ASCII, despliegue genérico de proyectos, contacto y CMS limitado a medios y títulos, todo con placeholders coherentes con la estética.

**Architecture:** Astro estático con islas React por sección (enfoque "secciones independientes"). Cada escena WebGL expone `createX(canvas, opts) → { setActive, dispose }` y solo una corre a la vez. El contenido llega de Sanity a través de una capa `src/lib/content.ts` que cae a un set local de placeholders cuando falta Sanity o un medio.

**Tech Stack:** Astro 5, `@astrojs/react`, React 19, Tailwind CSS v4, three, motion (framer-motion), Sanity (studio + `@sanity/client`), Vitest, Playwright, Web3Forms, Cloudflare Pages (wrangler).

**Spec:** `docs/superpowers/specs/2026-12-01-portafolio-design.md` (revisión 2). Referencias: `docs/reference/heatwave.tsx`, `docs/reference/intro-moodboard/*`.

## Global Constraints

- Paleta: `#78c0e0` sky, `#449dd1` bell, `#192bc2` persian, `#160a1a` coffee (fondo), `#9c0d38` amaranth. Tokens CSS `--stv-sky|bell|persian|coffee|amaranth`.
- Fuente display: Sarpanch (archivos `.ttf` de `Stv Motions insumos/Sarpanch/`, convertir a `.woff2` en `public/fonts/`).
- Locales `es` (por defecto) y `en`, ambos con prefijo en la URL (`/es/...`, `/en/...`).
- Presupuesto $0: Sanity free, YouTube, Cloudflare Pages free, Web3Forms free. Nada de servicios de pago.
- CTA de contacto visible en **cada pantalla**, incluidos los detalles de proyecto; en móvil barra inferior fija.
- Solo **un** contexto WebGL activo a la vez; fuera de pantalla se pausa (IntersectionObserver + `document.hidden`).
- `prefers-reduced-motion`: escenas quietas, sin travelling.
- Calidad `low` en móvil: menos monitores y cables, `pixelRatio ≤ 1`, sin bloom.
- Nada de la temática GTA (helicóptero, policía, wanted, dinero, bahía, palmeras).
- El CMS edita solo: imágenes, videos (YouTube), modelos `.glb`, títulos de sección y títulos/leyendas de proyectos, lista/orden de proyectos, links de contacto. Animaciones y layouts no.
- Todo contenido real (trabajos, textos finales, links) es placeholder en esta fase.
- Slugs de disciplina: `3d`, `ilustracion`, `motion`, `vj`, `diseno-web`, `desarrollo-web`. Grupos: `audiovisual` (3d, motion, vj), `static` (ilustracion), `web` (diseno-web, desarrollo-web).
- Entorno de trabajo del usuario: Windows. Scripts en Node, no en bash.

## Review Focus

1. **WebGL no disponible o contexto perdido** → la sección muestra un poster estático con el logo/título y el sitio sigue navegable. (Task 7, Task 8)
2. **Medio del CMS ausente o inválido** (imagen sin URL, `.glb` que no carga, ID de YouTube vacío) → placeholder de su tipo, sin error en consola que rompa la isla. (Task 3, Task 8, Task 9)
3. **Formulario de contacto falla o JS desactivado** → mensaje de error visible y enlace `mailto:` funcional. (Task 11)
4. **Móvil de gama baja** (viewport 390×844, sin `hover`) → calidad `low`, CTA en barra inferior, selector operable con toque. (Task 5, Task 8)
5. **Navegación directa a un proyecto por URL o botón atrás** → la página carga sola sin pasar por la intro, y atrás vuelve a la disciplina. (Task 10)

---

### Task 1: Scaffold, tokens y fuentes

**Files:**
- Create: `src/lib/shared.ts`, `package.json`, `astro.config.mjs`, `tsconfig.json`, `src/styles/global.css`, `src/layouts/Base.astro`, `public/fonts/sarpanch-*.woff2`, `vitest.config.ts`, `playwright.config.ts`, `tests/e2e/smoke.spec.ts`
- Copy: `docs/reference/heatwave.tsx`, `docs/reference/intro-moodboard/*`, `public/brand/logotipo.png` (de `Stv Motions insumos`)

**Interfaces:**
- Produces: layout `Base.astro` con props `{ locale: Locale; title: string }`; clases Tailwind `font-display` (Sarpanch) y colores `stv-*`; `src/lib/shared.ts` con `export type Locale = 'es'|'en'` y `export type Quality = 'high'|'low'|'reduced'` (tipos compartidos para que la Ola 2 corra en paralelo).

- [x] **Step 1:** `npm create astro@latest . -- --template minimal --typescript strict`; añadir `@astrojs/react`, `@tailwindcss/vite`, `three`, `@types/three`, `motion`, `vitest`, `@playwright/test`. Configurar i18n en `astro.config.mjs`: `locales: ['es','en'], defaultLocale: 'es', routing: { prefixDefaultLocale: true }`, `output: 'static'`.
- [x] **Step 2: Test e2e que falla**
```ts
test('raíz redirige a /es/ y usa la fuente display', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveURL(/\/es\/$/);
  const ff = await page.locator('h1').evaluate(e => getComputedStyle(e).fontFamily);
  expect(ff).toContain('Sarpanch');
});
```
- [x] **Step 3:** `npx playwright test smoke` → FAIL.
- [x] **Step 4:** Convertir TTF a woff2 (`npx ttf2woff2`), `@font-face` + `@theme` con los 5 colores en `global.css`, `Base.astro` con fondo `coffee`, `src/pages/index.astro` que redirige a `/es/`, `src/pages/[locale]/index.astro` con un `h1` placeholder.
- [x] **Step 5:** `npx playwright test smoke` → PASS.
- [x] **Step 6:** Commit `chore: scaffold astro + tailwind + i18n + sarpanch`.

### Task 2: i18n de UI

**Files:** Create `src/i18n/ui.ts`, `tests/unit/i18n.test.ts`

**Interfaces:**
- Consumes: `Locale` de `src/lib/shared.ts` (Task 1).
- Produces: `t(locale: Locale, key: UiKey): string`; `altLocalePath(path: string, to: Locale): string`.

- [x] **Step 1: Tests**
```ts
expect(t('es','cta.contact')).toBe('Contáctame');
expect(t('en','cta.contact')).toBe('Contact me');
expect(altLocalePath('/es/3d/proyecto-1','en')).toBe('/en/3d/proyecto-1');
expect(altLocalePath('/en/','es')).toBe('/es/');
```
- [x] **Step 2:** `npx vitest run i18n` → FAIL. **Step 3:** implementar (claves: `cta.contact`, `nav.intro`, `nav.about`, `nav.disciplines`, `nav.contact`, `selector.boot`, `selector.hint`, `contact.send`, `contact.ok`, `contact.error`, `contact.mailto`, `project.back`). **Step 4:** PASS. **Step 5:** Commit.

### Task 3: Capa de contenido con placeholders

**Files:** Create `src/lib/types.ts`, `src/data/disciplines.ts`, `src/data/placeholders.ts`, `src/lib/media.ts`, `src/lib/content.ts`, `tests/unit/content.test.ts`

**Interfaces:**
- Produces:
  - `type Group = 'audiovisual'|'static'|'web'`
  - `type Media = { kind: 'image'; src: string; alt: string } | { kind: 'youtube'; id: string; poster: string } | { kind: 'video'; src: string; poster: string } | { kind: 'model'; src: string }`
  - `type Discipline = { slug: string; group: Group; name: string; legend: string; stats: {label: string; value: string}[]; skills: string[]; card: Media; model: Media }`
  - `type Project = { slug: string; discipline: string; title: string; legend: string; cover: Media; gallery: Media[]; video?: Media; links: {label: string; href: string}[] }`
  - `type Site = { sectionTitles: Record<'about'|'disciplines'|'contact', string>; about: { title: string; body: string; media: Media }; contact: { email: string; links: {label: string; href: string}[] } }`
  - `withPlaceholder(m: Media | null | undefined, kind: Media['kind'], key: string): Media`
  - `getSite(l: Locale): Promise<Site>`, `getDisciplines(l): Promise<Discipline[]>`, `getProjects(l, discipline: string): Promise<Project[]>`, `getProject(l, discipline, slug): Promise<Project | null>`
- Nombre, leyenda, stats y skills de disciplina viven en `src/data/disciplines.ts` (código, no CMS); sus medios (`card`, `model`) vienen del CMS.

- [x] **Step 1: Tests**
```ts
test('sin SANITY_PROJECT_ID usa placeholders: 6 disciplinas en orden', async () => {
  const d = await getDisciplines('es');
  expect(d.map(x => x.slug)).toEqual(['3d','ilustracion','motion','vj','diseno-web','desarrollo-web']);
  expect(d.find(x => x.slug==='vj')!.group).toBe('audiovisual');
});
test('cada disciplina tiene 4 proyectos placeholder', async () => {
  expect(await getProjects('en','3d')).toHaveLength(4);
});
test('withPlaceholder reemplaza imagen sin src', () => {
  expect(withPlaceholder({kind:'image',src:'',alt:''},'image','3d-card').kind).toBe('image');
  expect((withPlaceholder(undefined,'image','3d-card') as any).src).toMatch(/^\/placeholders\//);
});
test('youtube sin id cae a imagen placeholder', () => {
  expect(withPlaceholder({kind:'youtube',id:'',poster:''},'youtube','x').kind).toBe('image');
});
test('getProject inexistente devuelve null', async () => {
  expect(await getProject('es','3d','no-existe')).toBeNull();
});
```
- [x] **Step 2:** FAIL. **Step 3:** implementar; las rutas de placeholder siguen la convención de la Task 4 (`/placeholders/<categoria>/<key>.webp`). **Step 4:** PASS. **Step 5:** Commit.

### Task 4: Placeholders visuales coherentes con la estética

Puede correr en paralelo con las Tasks 2, 3, 5 y 6.

**Files:** Create `public/placeholders/**`, `scripts/placeholders/manifest.json`, `scripts/placeholders/fallback.mjs`, `scripts/placeholders/videos.mjs`, `tests/unit/placeholders.test.ts`

**Interfaces:**
- Produces: archivos en `public/placeholders/` con estas claves (consumidas por `withPlaceholder`):
  - `cards/<slug>.webp` ×6 (900×1200): objeto de la disciplina en pantalla CRT, estilo ASCII/fósforo.
  - `projects/<slug>-<n>.webp` ×24 (1600×1000, n=1..4) y `gallery/<slug>-<n>-<g>.webp` ×48 (g=1..2).
  - `about/reel.mp4` (10 s, 1920×1080, H.264, sin audio) + `about/reel.webp` (poster).
  - `og/og.png` (1200×630), `brand/favicon.svg`.
  - `models/<slug>.glb` NO se genera aquí (la Task 8 usa primitivas).
- Dirección de arte para todas las imágenes (copiar literal en cada prompt): *"retrofuturistic machine, CRT monitor glow, scanlines, analog static, cables, cream and grey plastic housings, deep dark purple-black background #160a1a, blue screen light #449dd1 #78c0e0 #192bc2, accents of dark amaranth red #9c0d38, cinematic, voxel-ish detail, no text, no logos"*.

- [x] **Step 1: Test**: `manifest.json` lista las 81 claves; el test verifica que cada una existe en `public/placeholders/` y que las `.webp` miden lo indicado (leer con `sharp`).
- [x] **Step 2:** FAIL.
- [x] **Step 3:** Generar con el skill `blueprint-studio:asset-generator`: primero crear un Style "STV Retrofuturo" con `blueprint-studio:style-gym` a partir de `docs/reference/intro-moodboard/*` y la paleta; luego generar cards, covers y OG en ese Style. Alternativa: skill `cellcog:image-generation-cellcog` solo si su uso es gratuito (presupuesto $0). Lo que la cuota gratis no cubra lo genera `fallback.mjs` (sharp: ruido de estática, scanlines, viñeta, texto ASCII del slug en `#78c0e0` sobre `#160a1a`).
- [x] **Step 4:** `videos.mjs` arma `reel.mp4` con ffmpeg: secuencia de 5 covers con zoom lento + capa de ruido (`noise=alls=20:allf=t`), scanlines y viñeta; `-c:v libx264 -preset veryfast -crf 23 -an`.
- [x] **Step 5:** PASS. **Step 6:** Commit `chore: placeholders retrofuturistas`.

### Task 5: Shell: navbar, CTA persistente y sistema de secciones

**Files:** Create `src/components/shell/Navbar.astro`, `src/components/shell/ContactCta.astro`, `src/components/shell/LocaleSwitch.astro`, `src/lib/useActive.ts`, `src/lib/quality.ts`, `tests/unit/quality.test.ts`, `tests/e2e/cta.spec.ts`

**Interfaces:**
- Produces:
  - `detectQuality(env: { reducedMotion: boolean; coarsePointer: boolean; width: number; deviceMemory?: number }): Quality`
  - `useActive(ref: RefObject<Element>, margin?: string): boolean` (hook React; port de `useActive` en `heatwave.tsx`).
  - CTA: `<a data-cta="contact" href="#contacto">`; en detalle de proyecto `href="/<locale>/#contacto"`.

- [x] **Step 1: Tests**
```ts
expect(detectQuality({reducedMotion:true,coarsePointer:false,width:1920})).toBe('reduced');
expect(detectQuality({reducedMotion:false,coarsePointer:true,width:390})).toBe('low');
expect(detectQuality({reducedMotion:false,coarsePointer:false,width:1440,deviceMemory:2})).toBe('low');
expect(detectQuality({reducedMotion:false,coarsePointer:false,width:1440,deviceMemory:8})).toBe('high');
```
e2e (desktop 1440×900 y móvil 390×844): al hacer scroll a cada `section[data-section]` existe un `[data-cta="contact"]` visible en el viewport; en móvil está dentro de la barra inferior fija.
- [x] **Step 2:** FAIL. **Step 3:** implementar; navbar basada en la de `heatwave.tsx` (panel biselado, enlaces numerados `01..04`, menú móvil con Escape), sin el botón Play, con `ContactCta`. **Step 4:** PASS. **Step 5:** Commit.

### Task 6: Intro — generador de la estación (lógica pura)

**Files:** Create `src/components/intro/station/layout.ts`, `src/components/intro/station/cables.ts`, `src/components/intro/station/rng.ts`, `tests/unit/station.test.ts`

**Interfaces:**
- Consumes: `Quality` de `src/lib/shared.ts` (Task 1).
- Produces:
  - `type Channel = 'static'|'abstract'|'ascii'|'vector'|'span'`
  - `type MonitorSpec = { id: string; position: [number,number,number]; rotationY: number; size: [number,number]; style: 'tube'|'pc'|'arm'|'double'; channel: Channel; spanGroup?: number }`
  - `type ConsoleSpec = { position: [number,number,number]; rotationY: number; width: number; keys: number; faders: number; knobs: number; antennas: number }`
  - `type Station = { focus: [number,number,number]; chair: { position: [number,number,number]; height: number }; aquarium: MonitorSpec; monitors: MonitorSpec[]; consoles: ConsoleSpec[]; cables: [number,number,number][][] }`
  - `generateStation(seed: number, quality: Quality): Station`
  - `spanRect(group: MonitorSpec[]): { min: [number,number]; max: [number,number] }` (rectángulo común en el plano de proyección hacia `focus`).

- [x] **Step 1: Tests**
```ts
const hi = generateStation(7,'high'), lo = generateStation(7,'low');
test('determinista', () => expect(generateStation(7,'high')).toEqual(hi));
test('cantidades por calidad', () => {
  expect(hi.monitors.length).toBeGreaterThanOrEqual(24);
  expect(lo.monitors.length).toBeLessThanOrEqual(12);
  expect(hi.cables.length).toBeGreaterThanOrEqual(40);
  expect(lo.cables.length).toBeLessThanOrEqual(15);
});
test('todas las pantallas miran hacia el foco (silla)', () => {
  for (const m of hi.monitors) {
    const toFocus = Math.atan2(hi.focus[0]-m.position[0], hi.focus[2]-m.position[2]);
    expect(Math.abs(angleDiff(m.rotationY, toFocus))).toBeLessThan(0.35);
  }
});
test('el acuario es al menos 3× el área del monitor más grande', () => {
  const area = (s:[number,number]) => s[0]*s[1];
  expect(area(hi.aquarium.size)).toBeGreaterThanOrEqual(3*Math.max(...hi.monitors.map(m=>area(m.size))));
});
test('la silla es diminuta frente a la estación', () => {
  const top = Math.max(...hi.monitors.map(m => m.position[1] + m.size[1]/2));
  expect(top / hi.chair.height).toBeGreaterThanOrEqual(8);
});
test('hay al menos 2 grupos span con ≥3 monitores', () => {
  const groups = new Map<number,number>();
  hi.monitors.forEach(m => m.spanGroup!==undefined && groups.set(m.spanGroup,(groups.get(m.spanGroup)??0)+1));
  expect([...groups.values()].filter(n=>n>=3).length).toBeGreaterThanOrEqual(2);
});
test('cada cable tiene ≥4 puntos y empieza en una consola o monitor', ...);
```
- [x] **Step 2:** FAIL. **Step 3:** implementar: monitores en anfiteatro (3-5 filas en arco, radio creciente con la altura) hacia `focus`; acuario centrado detrás de la silla; consolas en arco bajo; cables con puntos de control que caen por gravedad entre dos anclajes (catenaria aproximada) más algunos colgando del techo. `rng.ts` = mulberry32. **Step 4:** PASS. **Step 5:** Commit.

### Task 7: Intro — escena three.js

**Files:** Create `src/components/intro/screens/crtMaterial.ts`, `src/components/intro/screens/channels.glsl.ts`, `src/components/intro/screens/aquarium.glsl.ts`, `src/components/intro/title/sdfGlyph.ts`, `src/components/intro/createIntro.ts`, `src/components/intro/Intro.tsx`, `tests/unit/sdfGlyph.test.ts`, `tests/e2e/intro.spec.ts`

**Interfaces:**
- Consumes: `generateStation`, `spanRect` (Task 6); `detectQuality`, `useActive` (Task 5).
- Produces:
  - `createIntro(canvas: HTMLCanvasElement, opts: { quality: Quality; logoSrc: string; word: string; font: string; onReady: () => void }): Promise<{ setActive(a: boolean): void; dispose(): void }>`
  - `<Intro locale word="MOTIONS" logoSrc="/brand/logotipo.png" />` (isla `client:only="react"`), con `<img>` poster de respaldo.
  - `glyphField(char, font, height)` portado de `heatwave.tsx` sin cambios de algoritmo.

- [x] **Step 1: Tests** unitarios: `glyphField('M', 'Sarpanch', 1)` devuelve textura con `width>0` y `spread>0` (jsdom + `canvas` npm, o `test.skip` si no hay canvas y cubrirlo en e2e). e2e: en `/es/` el `canvas[data-scene="intro"]` obtiene `data-ready="true"` en < 8 s; una captura del canvas no es de un solo color (varianza de píxeles > umbral); con `page.emulateMedia({ reducedMotion: 'reduce' })` dos capturas separadas 1 s son iguales; con WebGL deshabilitado (`--disable-webgl`) se ve el poster y no hay errores no capturados.
- [x] **Step 2:** FAIL.
- [x] **Step 3:** Implementar la escena:
  - Carcasas: `InstancedMesh` de cajas biseladas por `style` en crema/gris; consolas con teclas, faders y perillas instanciados; antenas como cilindros; cables con `TubeGeometry` sobre `CatmullRomCurve3` fusionados (`mergeGeometries`), color negro/gris con algunos en amaranto y azul.
  - Pantallas: un `ShaderMaterial` compartido con uniforms `uChannel`, `uTime`, `uSpanRect`, `uSpanUv` (true en `span`); funciones de canal estática/abstracta/ASCII/vector; capa CRT (curvatura de barril, scanlines, viñeta, aberración). Colores de pantalla en azules STV; ASCII en `#78c0e0`.
  - Acuario: cáusticas con ruido, rayos de luz, peces como puntos animados.
  - Título: logo como plano con textura `logoSrc`; debajo "MOTIONS" con el raymarching SDF de `heatwave.tsx` (paleta amaranto cromado: top `#ff6b8a`, mid `#9c0d38`, bottom `#4a0418`, side `#160a1a`, edge `#78c0e0`). Las letras se encienden con parpadeo (`FLICKER` del original) en lugar de salir del agua; clic en letra = salto y giro (sin wanted).
  - Cámara: travelling de 3,5 s desde la altura de la silla hacia arriba y atrás; luego sigue al puntero (`orbit {yaw:5,pitch:2.5}`, `follow 0.9`).
  - Post: `EffectComposer` con grano y viñeta; `UnrealBloomPass` solo en `high`.
  - `reduced`: estado final quieto; `low`: `pixelRatio 1`, sin bloom.
  - `webglcontextlost` → `dispose()` y mostrar poster.
- [ ] **Step 4:** PASS. Correr `/parallax-threejs:init` una vez y `/parallax-threejs:memcheck` tras montar y desmontar la intro 3 veces (sin geometrías ni texturas huérfanas). Verificar a ojo contra `docs/reference/intro-moodboard/` (captura en `tests/e2e/__screens__/intro.png` adjunta al commit).
- [x] **Step 5:** Commit `feat: intro estación VJ procedural`.

### Task 8: Selector CRT con menú ASCII

**Files:** Create `src/components/selector/asciiObject.ts`, `src/components/selector/primitives.ts`, `src/components/selector/CrtSelector.tsx`, `tests/unit/primitives.test.ts`, `tests/e2e/selector.spec.ts`

**Interfaces:**
- Consumes: `Discipline[]` (Task 3), `useActive` (Task 5), `Quality` (Task 1).
- Produces: `<CrtSelector locale disciplines={Discipline[]} />` (isla `client:visible`); cada opción es un `<a href="/<locale>/<slug>/">`; `createAsciiObject(container, { modelSrc?: string; fallback: PrimitiveKind }) → { show(kind|src): void; setActive(a): void; dispose(): void }`; `primitiveFor(slug): PrimitiveKind`.

- [x] **Step 1: Tests** `primitiveFor` devuelve un tipo distinto para cada uno de los 6 slugs (cubo facetado para 3d, lápiz para ilustracion, rollo de película para motion, mezclador para vj, ventana de navegador para diseno-web, llaves `{}` para desarrollo-web). e2e: la sección arranca con texto de boot y luego lista 6 opciones; `ArrowDown` ×2 + `Enter` navega a `/es/motion/`; tocar una opción en 390×844 navega; la opción resaltada muestra nombre, leyenda, stats y skills; con `modelSrc` inválido se ve la primitiva.
- [x] **Step 2:** FAIL. **Step 3:** implementar: marco CRT en CSS/SVG con curvatura, scanlines y glow; boot de 1,2 s (líneas de texto tipo BIOS con `selector.boot`); objeto girando con `AsciiEffect` de three (charset `" .:-=+*#%@"`, color `#78c0e0`); el objeto carga `.glb` con `GLTFLoader` si hay `model.src`, si no la primitiva. Libera el renderer al salir de pantalla. **Step 4:** PASS. **Step 5:** Commit.

### Task 9: Presentación con scroll-expansion

**Files:** Create `src/components/about/ScrollExpansion.tsx`, `tests/e2e/about.spec.ts`

**Interfaces:**
- Consumes: `Site['about']` (Task 3).
- Produces: `<ScrollExpansion media={Media} title body />` (isla `client:visible`).

- [x] **Step 1: Test e2e:** al hacer scroll dentro de la sección, el ancho del contenedor de media crece de ≤ 40 % a ≥ 95 % del viewport y luego aparece el texto; con `reduced` se muestra expandido sin animación; con `media.kind==='youtube'` y sin red a YouTube se ve el poster.
- [x] **Step 2:** FAIL. **Step 3:** implementar con `motion` (`useScroll` + `useTransform`) sobre una sección `sticky` de 250 vh; video local con `muted autoplay loop playsinline`; YouTube con `youtube-nocookie.com` solo tras expandir. **Step 4:** PASS. **Step 5:** Commit.

### Task 10: Rutas de disciplina y proyecto (despliegue genérico)

**Files:** Create `src/pages/[locale]/index.astro` (componer secciones), `src/pages/[locale]/[discipline]/index.astro`, `src/pages/[locale]/[discipline]/[project].astro`, `src/components/projects/ProjectGrid.astro`, `src/components/projects/ProjectDetail.astro`, `src/components/projects/MediaView.astro`, `tests/e2e/routes.spec.ts`

**Interfaces:**
- Consumes: `getDisciplines`, `getProjects`, `getProject` (Task 3); `t`, `altLocalePath` (Task 2); `ContactCta` (Task 5).
- Produces: `getStaticPaths` para 2 locales × 6 disciplinas × 4 proyectos; `<ClientRouter />` en `Base.astro`; atributo `data-group` en la página de disciplina (lo usará la Fase 2 para elegir patrón).

- [x] **Step 1: Tests e2e:** `/en/vj/` lista 4 cards con título y leyenda; clic abre `/en/vj/<slug>/` con transición; `goBack()` vuelve a `/en/vj/`; abrir `/es/3d/<slug>/` directo carga sin intro y con CTA; el selector de idioma en un proyecto lleva al mismo proyecto en el otro idioma; `/es/3d/no-existe/` da 404.
- [x] **Step 2:** FAIL. **Step 3:** implementar; página de disciplina con fondo `coffee`, scanlines sutiles y cuadrícula de cards (filtro CRT por CSS); detalle con galería simple (Fase 2 trae la disolución por ruido) y `MediaView` que resuelve `image|youtube|video`. **Step 4:** PASS. **Step 5:** Commit.

### Task 11: Contacto

**Files:** Create `src/components/contact/ContactSection.astro`, `src/components/contact/ContactForm.tsx`, `tests/e2e/contact.spec.ts`

**Interfaces:**
- Consumes: `Site['contact']` (Task 3); `PUBLIC_WEB3FORMS_KEY` (env).
- Produces: sección `id="contacto"` (destino de todos los CTA).

- [x] **Step 1: Tests e2e** (con `page.route('https://api.web3forms.com/submit', ...)`): envío válido muestra `contact.ok`; respuesta 500 muestra `contact.error` y el enlace `mailto:`; email inválido bloquea el envío con mensaje; con JS deshabilitado el `<form>` hace POST nativo a Web3Forms y el `mailto:` sigue visible; se ven enlaces a email, redes, LinkedIn y Workana (placeholders).
- [x] **Step 2:** FAIL. **Step 3:** implementar (estilo de terminal CRT, botón en amaranto). **Step 4:** PASS. **Step 5:** Commit.

### Task 12: Sanity (solo medios y títulos)

**Files:** Create `studio/` (`sanity.config.ts`, `schemas/siteSettings.ts`, `schemas/disciplineMedia.ts`, `schemas/project.ts`), `src/lib/sanity.ts`, Modify `src/lib/content.ts`, Test `tests/unit/sanity-map.test.ts`

**Interfaces:**
- Consumes: tipos de Task 3.
- Produces: `mapProject(doc: SanityProject, l: Locale): Project`, `mapDisciplineMedia(doc, l)`, `mapSite(doc, l)`; `content.ts` usa Sanity si existen `SANITY_PROJECT_ID` y `SANITY_DATASET`.
- Esquemas (campos exactos):
  - `siteSettings`: `sectionTitles {about,disciplines,contact}` con `{es,en}`; `aboutMedia` (image | `youtubeId`); `logoModel` (file .glb); `contact { email, links[{label,href}] }`.
  - `disciplineMedia`: `slug` (lista cerrada de los 6), `card` (image), `model` (file, `accept: '.glb'`).
  - `project`: `discipline` (lista cerrada), `slug`, `order`, `title {es,en}`, `legend {es,en}`, `cover` (image), `gallery[]` (image), `youtubeId`, `links[]`.

- [x] **Step 1: Tests** de los mapeos con documentos de ejemplo: idioma correcto, `order` respetado, imagen sin asset → placeholder, `youtubeId` vacío → sin video.
- [x] **Step 2:** FAIL. **Step 3:** implementar; ningún esquema expone campos de animación o layout. **Step 4:** PASS. **Step 5:** Commit.

### Task 13: Deploy en Cloudflare Pages y verificación final

**Files:** Create `wrangler.toml`, `docs/DEPLOY.md`, `.env.example`, `public/robots.txt`; Modify `Base.astro` (meta OG, favicon, `hreflang`).

- [ ] **Step 1:** `npm run build` sin errores; `npx vitest run` y `npx playwright test` en verde (desktop y móvil).
- [ ] **Step 2:** Lighthouse móvil en `/es/`: Accessibility ≥ 90, Best Practices ≥ 90; LCP del poster < 3 s en "Slow 4G".
- [ ] **Step 3:** `docs/DEPLOY.md`: crear proyecto en Cloudflare Pages (`npm run build`, salida `dist`), variables `SANITY_PROJECT_ID`, `SANITY_DATASET`, `PUBLIC_WEB3FORMS_KEY`; deploy hook de Cloudflare + webhook de Sanity al publicar.
- [ ] **Step 4:** `npx wrangler pages deploy dist` (lo ejecuta el usuario con su cuenta). Commit `chore: deploy`.

## Paralelismo (flujo multiagente)

- Ola 1: Task 1.
- Ola 2 (en paralelo): Tasks 2, 3, 4, 5, 6.
- Ola 3 (en paralelo): Tasks 7, 8, 9, 11, 12.
- Ola 4: Task 10, luego Task 13.
