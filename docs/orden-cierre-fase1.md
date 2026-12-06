# Orden: cierre de Fase 1

Estado al 2026-12-02 (revisado por Claude en claude.ai):
- Tasks 1-12 hechas y en commits. `npm run build` OK (64 páginas). Unit: 61 OK, 1 skipped. E2E: 88/88 OK.
- Pendiente del plan: **Task 7 Step 4** (memcheck + revisión visual contra el moodboard) y **Task 13 Step 4** (deploy, lo hace el usuario).
- El plan y el spec quedaron en `portfolio-docs/docs/superpowers/`, no en `docs/superpowers/`.

Reglas: seguir `CLAUDE.md` (la sesión principal solo orquesta; subagentes por tarea; salidas largas a `logs/`).

## Tarea A — Orden del repo
1. Mover `portfolio-docs/docs/superpowers/` a `docs/superpowers/` (plans, specs, orden-fase1-contexto.md). Las referencias ya están en `docs/reference/`: no duplicar.
2. Borrar `portfolio-docs/` y `portfolio-docs.zip`. Añadir a `.gitignore`: `logs/`, `test-results/`, `playwright-report/`, `dist/`, `.astro/`.
3. Commit `chore: docs en su lugar y limpieza`.

## Tarea B — Cerrar Task 7 Step 4: la intro no cumple el spec visual
Captura actual en móvil (`tests/e2e/__screens__/intro.png`) muestra estos fallos frente al spec (sección 5.2) y al moodboard:
1. **"MOTIONS" se corta** por la derecha en 390 px. Debe caber completo en cualquier ancho (escalar al ancho como `layout()` de `docs/reference/heatwave.tsx`, filas: 1 en ancho, puede ir en 1 fila más pequeña en alto).
2. **Logo diminuto.** El logo STV debe medir al menos el 60 % del ancho de "MOTIONS" y estar encima.
3. **No se ve la silla ni la escala.** Al terminar el travelling la silla debe verse, pequeña, en el tercio inferior, con la maquinaria elevándose sobre ella. Es el concepto central.
4. **No hay caos de cables.** Los cables deben atravesar visiblemente la composición (también en `low`: mínimo 15 visibles en cuadro).
5. **Los monitores forman una pared plana.** Deben formar un anfiteatro de 3-5 filas en arco que converge hacia la silla, apilados en altura; pantallas de distintos tamaños.
6. **El grano tapa todo.** Bajar el grano global a ~0.035 (como el `GRADE_FRAGMENT` del original); la estática y el CRT van **dentro de las pantallas**, no sobre todo el cuadro.
7. El acuario debe leerse claramente como la pantalla más grande, detrás de la silla.

Pasos:
- Añadir un hook de depuración `window.__intro` (solo en dev) con `titleBounds()` (bbox proyectado de logo y título en píxeles) y `chairOnScreen()`.
- Tests e2e nuevos en `tests/e2e/intro.spec.ts`, en 390×844 y 1440×900, al terminar el travelling: título completo dentro del canvas; ancho del logo ≥ 0.6 × ancho del título; `chairOnScreen()` es true y su y está en el tercio inferior.
- Corregir `createIntro.ts` / `station.ts` / `layout.ts` hasta que pasen. Revisar shaders con el agente `parallax-threejs:shader-reviewer`.
- Correr `/parallax-threejs:init` (una vez) y `/parallax-threejs:memcheck` tras montar y desmontar la intro 3 veces: sin geometrías ni texturas huérfanas.
- Guardar capturas `tests/e2e/__screens__/intro-mobile.png` y `intro-desktop.png`; compararlas con 2 imágenes del moodboard (`sala-control.png`, `trono-monitores-azul.png`) y anotar en el commit qué queda distinto.
- Marcar Task 7 Step 4 en `docs/superpowers/plans/2026-12-01-fase1-portafolio.md`. Commit `fix: intro cumple composición del spec`.

## Tarea C — Verificación final y preview local
1. `npm run build > logs/build.txt 2>&1`, `npx vitest run > logs/unit.txt`, `npx playwright test --reporter=line > logs/e2e.txt`; leer solo el final de cada log. Todo en verde.
2. `npm run preview` y dejarlo corriendo; informar la URL (por defecto `http://localhost:4321/es/`).
3. No hacer deploy: Task 13 Step 4 la ejecuta el usuario.
