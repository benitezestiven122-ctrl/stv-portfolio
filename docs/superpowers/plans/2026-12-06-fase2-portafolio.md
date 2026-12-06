# Portafolio STV Motions — Fase 2 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development. La sesión principal solo orquesta (ver `CLAUDE.md`). Steps con checkbox (`- [ ]`). Marcar al terminar cada tarea y hacer commit.

**Goal:** Reducir a 4 disciplinas con jerarquía, añadir el gancho de propuesta de valor, desplegar cada disciplina con su componente inmersivo de 21st, unificar transiciones y bordes con dither, galería morph, footer con acceso a Sanity Studio y dominio propio, listo para deploy.

**Spec base:** `docs/superpowers/specs/2026-12-01-portafolio-design.md`. Este plan **reemplaza** las secciones 5.4, 5.5 (grupos) y 6 (acceso al CMS) donde choquen; los cambios están en "Cambios de spec".

**Fuente de los componentes:** `Componentes21st.txt` (raíz del repo). Contiene, por líneas: WorksWheel 1-402, HaloRingHero 407-1210, Endless 1213-1502 (repetido 1505-1794, ignorar la copia), DitherHelixCarousel 1796-2982, MorphGallery 2985-fin. Leer solo el rango del componente de la tarea. Mover el archivo a `docs/reference/componentes21st.txt` en la Task 1.

## Cambios de spec (decididos por el usuario, 2026-12-06)

1. **4 disciplinas, en este orden (jerarquía):**

| # | slug | ES | EN | Absorbe | Componente | Objeto ASCII |
|---|---|---|---|---|---|---|
| 1 | `motion` | Motion y audiovisual | Motion & audiovisual | 3D, 2D/motion | Endless (corredor) | rollo de película |
| 2 | `vj` | VJ | VJ | — | DitherHelixCarousel | mezclador |
| 3 | `ilustracion` | Ilustración | Illustration | — | WorksWheel | lápiz |
| 4 | `desarrollo` | Desarrollo | Development | diseño web, desarrollo web | HaloRingHero | llaves `{}` |

   El orden manda en selector CRT, navbar, páginas y Sanity. Se eliminan `3d`, `diseno-web`, `desarrollo-web` (el sitio no está publicado: sin redirecciones).
2. **Gancho** (HTML, visible en el primer cuadro de la intro, sobre la escena):
   - ES: "Creativo multidisciplinario. Combino software y técnicas análogas para crear productos, servicios y experiencias únicas, a la medida y de calidad profesional."
   - EN: "Multidisciplinary creative. I combine software and analog techniques to create unique products, services and experiences — tailored and professional-grade."
   - En los monitores de la estación: cada pocos segundos algunas pantallas se interrumpen con glitch y muestran una keyword del perfil.
3. **Dither** como lenguaje común: el carrusel VJ usa el efecto dither con **puntos más pequeños** que el original; el mismo dither (fino) se aplica a los **bordes** de los 4 componentes de disciplina y a la **transición** entre disciplinas y desde/hacia el inicio.
4. **Edición:** link "Editar" en un footer nuevo que abre **Sanity Studio** (`npx sanity deploy`, URL `https://<nombre>.sanity.studio`). La llave es la cuenta de Sanity del usuario. Sin modo de edición propio.
5. **Dominio:** gratuito vía DigitalPlat, DNS en Cloudflare, sitio en Cloudflare Pages.

## Global Constraints

- Todo lo de Fase 1 sigue vigente (paleta, Sarpanch, $0, CTA en cada pantalla, un solo contexto WebGL activo, reduced motion, calidad `low`, placeholders).
- `cell` del dither: **3 device px** en desktop y **2.5** en `low` (el original usa 7.5). Un único valor exportado `DITHER_CELL` en `src/lib/dither/constants.ts`.
- Colores del dither: página `#160a1a`, tono encendido `#78c0e0`.
- Cada componente de disciplina: recibe datos por props (nunca URLs de demo de 21st), se pausa fuera de pantalla, libera recursos al desmontar, tiene `reduced` estático y cae a `ProjectGrid` si no hay WebGL o falla.
- `@/lib/utils` → crear `src/lib/utils.ts` con `cn()`; añadir dependencia `gsap`.
- Keywords en código: `src/data/keywords.ts` (lista propuesta abajo; el usuario la puede editar).

## Review Focus

1. **Transición dither sin JS o con reduced motion** → la navegación funciona igual, sin overlay, sin bloquear clics. (Task 4)
2. **Disciplina con 1 solo proyecto o con 12** → cada componente sigue funcionando (sin huecos ni división por cero; repite o espacía). (Tasks 5-8)
3. **Imagen de Sanity sin CORS o que falla al cargar** → la card usa su placeholder, el componente no queda negro. (Tasks 5-8)
4. **Texto del gancho en 390 px y en EN** → se lee completo, no tapa el CTA ni el título "MOTIONS". (Task 3)
5. **Volver atrás desde un proyecto a la disciplina** → el componente se re-monta sin fugas (memcheck) y conserva el proyecto que estaba al frente si es posible. (Tasks 5-8)

---

### Task 1: 4 disciplinas y orden

**Files:** Modify `src/lib/types.ts`, `src/data/disciplines.ts`, `src/data/projects.ts`, `src/data/placeholders.ts`, `src/components/selector/primitives.ts`, `studio/schemas/*.ts`, `scripts/placeholders/manifest.json`, tests afectados. Move `Componentes21st.txt` → `docs/reference/componentes21st.txt`.

**Interfaces:**
- `type Pattern = 'endless'|'helix'|'wheel'|'halo'` reemplaza a `Group`; `Discipline.pattern: Pattern`.
- `DISCIPLINE_ORDER = ['motion','vj','ilustracion','desarrollo'] as const`.

- [x] Tests primero: `getDisciplines('es')` devuelve exactamente los 4 slugs en ese orden con su `pattern`; `primitiveFor` da 4 tipos distintos; esquemas Sanity aceptan solo esos 4 slugs; e2e del selector: `ArrowDown` ×1 + `Enter` → `/es/vj/`; `/es/3d/` da 404.
- [x] Implementar. Placeholders: `motion` reutiliza imágenes de `3d` y `motion`; `desarrollo` las de `diseno-web` y `desarrollo-web` (renombrar/copiar con el script, 6 proyectos por disciplina para probar volumen). Cards nuevas con `fallback.mjs`.
- [x] Build + unit + e2e en verde. Commit `feat: 4 disciplinas con jerarquía`.

### Task 2: Keywords en los monitores

**Files:** Create `src/data/keywords.ts`; Modify `src/components/intro/screens/channels.glsl.ts`, `crtMaterial.ts`, `createIntro.ts`; Test `tests/unit/keywords.test.ts`.

Lista inicial (ES/EN donde aplique): `Motion graphics`, `3D`, `VJ`, `Live visuals`, `Ilustración / Illustration`, `Desarrollo web / Web dev`, `Blender`, `After Effects`, `TouchDesigner`, `Resolume`, `three.js`, `Astro`, `Análogo + digital / Analog + digital`, `A la medida / Tailored`, `Calidad profesional / Pro-grade`, `Experiencias / Experiences`.

**Interfaces:** `keywordAtlas(words: string[], font: string): { texture: CanvasTexture; rects: [u0,v0,u1,v1][] }`; scheduler `nextInterruption(rng, t): { monitorIds: string[]; word: number; until: number }`.

- [x] Tests: el scheduler interrumpe 1-3 monitores cada 3-6 s, nunca el acuario ni un grupo span completo, cada interrupción dura 1.2-2 s; determinista con seed.
- [x] Canal `keyword` en el shader: glitch de entrada (desplazamiento horizontal + estática 150 ms), texto en Sarpanch `#78c0e0` con scanlines, glitch de salida. Locale actual elige el idioma de la palabra.
- [x] `reduced`: sin interrupciones. Commit `feat: keywords en monitores`.

### Task 3: Gancho en HTML sobre la intro

**Files:** Modify `src/components/intro/Intro.tsx`, `src/i18n/ui.ts` (claves `hook.title`, `hook.body`), `src/pages/[locale]/index.astro` (el `<h1>` deja de ser "STV Motions" oculto y pasa a ser el gancho), `tests/e2e/intro.spec.ts`.

- [x] Tests e2e (390×844 y 1440×900): el `h1` del gancho es visible en el primer cuadro (antes de `data-ready`), su texto coincide con el de "Cambios de spec" en ES y EN, no se superpone con `[data-cta="contact"]` ni con el bbox de `window.__intro.titleBounds()`.
- [x] Implementar: "Creativo multidisciplinario." como línea grande (Sarpanch) y el resto como cuerpo; bloque en el tercio inferior en desktop y bajo el título en móvil; fondo con degradado sutil para contraste AA; aparece con un fade de 400 ms (inmediato en `reduced`).
- [x] Commit `feat: gancho de propuesta de valor`.

### Task 4: Módulo dither compartido y transiciones

**Files:** Create `src/lib/dither/constants.ts`, `src/lib/dither/bayer.glsl.ts` (extraer `bayer8` y `quantise` de DitherHelix), `src/lib/dither/ditherEdge.ts`, `src/components/shell/DitherTransition.tsx`; Modify `src/layouts/Base.astro`; Tests `tests/unit/dither.test.ts`, `tests/e2e/transition.spec.ts`.

**Interfaces:**
- `DITHER_CELL`, `DITHER_CELL_LOW`, `DITHER_PAGE = '#160a1a'`, `DITHER_LIT = '#78c0e0'`.
- `BAYER8_GLSL: string` (función `float bayer8(vec2)`).
- `applyDitherEdge(fragmentSource: string, opts: { band: number }): string` — inyecta en un shader el fundido a dither en los bordes superior/inferior (`band` = fracción de alto, 0.18 por defecto).
- `<DitherTransition />`: overlay fijo (canvas 2D a resolución de celda) que en `astro:before-preparation` cubre la pantalla con dither de 0→1 en 350 ms y en `astro:after-swap` lo disuelve 1→0 en 450 ms.

- [x] Tests: la matriz bayer8 tiene 64 umbrales únicos en [0,1); e2e: al ir de `/es/` a `/es/vj/` aparece el overlay y desaparece < 1 s; con `reducedMotion: 'reduce'` no aparece; con JS deshabilitado los links navegan normal; el overlay tiene `pointer-events: none`.
- [x] Commit `feat: transiciones dither`.

### Tasks 5-8: Componentes de disciplina (en paralelo)

Común a las 4:
- **Files:** Create `src/components/disciplines/<Nombre>.tsx`; Modify `src/pages/[locale]/[discipline]/index.astro` (elige el componente por `discipline.pattern`, `client:only="react"`, con `<ProjectGrid>` dentro de `<noscript>` y como fallback de error); Test `tests/e2e/discipline-<slug>.spec.ts`.
- **Props:** `{ locale: Locale; items: { slug: string; image: string; title: string; legend: string; href: string }[]; quality: Quality }`.
- Quitar demo data, wordmarks y URLs de 21st; paleta STV; `useActive` para pausar; dispose completo; `reduced` estático; fallo de WebGL → `ProjectGrid`.
- Aplicar `applyDitherEdge` (o el equivalente CSS para componentes DOM) en bordes superior e inferior.
- Ambientación (spec 5.5): capa de fondo con props retrofuturistas del grupo, en imagen placeholder generada con Asset Generator o `fallback.mjs` (`public/placeholders/ambient/<slug>.webp`, 1920×1080), oscurecida al 40 %.
- **Tests e2e comunes:** con 1, 4 y 12 items no hay errores de consola; clic/Enter en el item del frente abre su `href`; `goBack()` vuelve y el componente funciona; con WebGL deshabilitado se ve `ProjectGrid`; CTA visible; captura desktop y móvil en `test-results/screens/`; `/parallax-threejs:memcheck` sin fugas tras 3 montajes (solo los WebGL).

- [x] **Task 5 — `motion` / EndlessCorridor** (líneas 1213-1502): las piezas del corredor son las portadas; filtro CRT sobre cada card (scanlines + curvatura leve + aberración); fondo: racks de monitores y cables. Commit `feat: disciplina motion con corredor`.
- [x] **Task 6 — `vj` / DitherHelix** (líneas 1796-2982): `cell={DITHER_CELL}`, `accent="#78c0e0"`, sin `brand`; el título del frente usa Sarpanch; fondo: muro de pantallas. Commit `feat: disciplina vj con hélice dither`.
- [ ] **Task 7 — `ilustracion` / WorksWheel** (líneas 1-402): card con filtro de fósforo y grano; fondo: mesa de luz / escáner retro. Commit `feat: disciplina ilustración con rueda`.
- [ ] **Task 8 — `desarrollo` / HaloRing** (líneas 407-1210): cards como ventanas de terminal (barra superior con 3 puntos y título en mono); fondo: terminales y servidores retro. Commit `feat: disciplina desarrollo con anillo`.

### Task 9: Galería morph en el detalle de proyecto

**Files:** Create `src/components/projects/MorphGallery.tsx` (líneas 2985-fin); Modify `ProjectDetail.astro`; Test en `tests/e2e/routes.spec.ts`.

- [ ] Tests: con 2+ imágenes, flecha derecha cambia de imagen con transición y el índice avanza; con 1 imagen no hay controles; sin WebGL hay fundido simple; teclado y swipe funcionan.
- [ ] Commit `feat: galería morph`.

### Task 10: Footer con acceso al editor

**Files:** Create `src/components/shell/Footer.astro`; Modify `Base.astro`, `src/i18n/ui.ts` (`footer.edit`, `footer.rights`), `.env.example` (`PUBLIC_STUDIO_URL`), `docs/DEPLOY.md`.

- [x] Tests e2e: el footer está en todas las páginas; muestra email, redes, LinkedIn y Workana (de `Site.contact`); el link "Editar / Edit" apunta a `PUBLIC_STUDIO_URL` con `rel="nofollow noopener"` y `target="_blank"`; si la variable falta, el link no se renderiza.
- [x] `docs/DEPLOY.md`: añadir "Sanity Studio": `cd studio && npx sanity login && npx sanity deploy` (elige nombre → `https://<nombre>.sanity.studio`), poner esa URL en `PUBLIC_STUDIO_URL`, y en manage.sanity.io > API > CORS origins añadir el dominio final y `http://localhost:4321`.
- [x] Commit `feat: footer con acceso a Sanity Studio`.

### Task 11: Dominio propio

**Files:** Modify `astro.config.mjs` (`site: process.env.PUBLIC_SITE_URL ?? 'https://stv-motions.pages.dev'`), `public/robots.txt` → generar desde `src/pages/robots.txt.ts`, `.env.example`, `docs/DEPLOY.md`.

- [x] Test: el build con `PUBLIC_SITE_URL=https://ejemplo.dpdns.org` produce canonical, OG y `hreflang` con ese dominio y `robots.txt` con su sitemap.
- [x] `docs/DEPLOY.md`, sección "Dominio DigitalPlat": registrar dominio en dash.domain.digitalplat.org; en Cloudflare añadir el dominio (plan Free) y copiar sus 2 nameservers en DigitalPlat; en Pages > Custom domains añadir el dominio; poner `PUBLIC_SITE_URL` en las variables de Pages.
- [x] Commit `feat: dominio configurable`.

### Task 12: Verificación final

- [ ] `npm run build`, `npx astro check`, `npx vitest run`, `npx playwright test --reporter=line` en verde (salidas a `logs/`).
- [ ] FPS con `?fps` en `low` (390×844, CPU throttling ×4): ≥ 30 en intro y en cada disciplina.
- [ ] Capturas de las 4 disciplinas e intro (desktop y móvil) en `test-results/screens/`.
- [ ] Dejar corriendo `npm run preview -- --host` e informar la URL de red. No hacer deploy.

## Paralelismo

- Ola 1: Task 1.
- Ola 2: Tasks 2, 3, 4, 10, 11.
- Ola 3: Tasks 5, 6, 7, 8, 9 (dependen de 1 y 4).
- Ola 4: Task 12.
