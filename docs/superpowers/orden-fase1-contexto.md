# Orden: continuar Fase 1 con presupuesto de contexto

Usa superpowers:subagent-driven-development para continuar el plan
`docs/superpowers/plans/2026-12-01-fase1-portafolio.md`
(spec: `docs/superpowers/specs/2026-12-01-portafolio-design.md`).
Ejecución continua, sin check-ins salvo acciones destructivas, de seguridad o publicación externa.

## Estado al arrancar (verificar con ledger + git, no con memoria)

- Fuente de verdad: ledger `progress.md` del workspace SDD (obtener ruta con el script `sdd-workspace`) + `git log --oneline -15` + `git status --short`.
- Task 1 commiteada. Tasks 2, 3, 5, 6 tienen código sin commitear; `npx vitest run` 18/18 y `npm run build` OK.
- Task 6 pendiente: cables como polilíneas `[number,number,number][][]` con ≥4 puntos que empiezan en consola/monitor, test real (reemplazar placeholder en `tests/unit/station.test.ts`), `rng.ts` con mulberry32 estándar, borrar o arreglar `cables.ts` (Math.random, import faltante).
- Task 4 pendiente: placeholders. Primero delegar a agente `blueprint-studio:asset-creator`; si falla, fallback `scripts/placeholders/fallback.mjs` con sharp.
- Después: Ola 3 (T7, T8, T9, T11, T12), Ola 4 (T10, luego T13), review final.

## Reglas de lectura (contexto)

1. Nunca leer el plan ni el spec completos. Usar `scripts/task-brief PLAN N` y leer solo el brief.
2. Antes de leer un archivo: `Grep` para ubicar, luego `Read` con `offset`/`limit`. Archivo completo solo si <150 líneas y se va a editar.
3. No releer un archivo después de `Edit`/`Write`.
4. Búsquedas amplias o "¿dónde está X?": delegar a `caveman:cavecrew-investigator` (devuelve tabla file:line).
5. Salida de comandos siempre recortada:
   - tests: `npx vitest run --reporter=dot 2>&1 | tail -15`
   - build: `npm run build 2>&1 | tail -10`
   - git: `git status --short`, `git log --oneline -10`, `git diff --stat` (nunca `git diff` completo en el hilo principal).
6. Screenshots solo si hace falta verificar algo visual; usar `scale: 0.5`.
7. No volver a invocar skills ya cargadas en la sesión.
8. Nunca buscar ni leer en `playwright-report/`, `test-results/`, `portfolio-docs.zip`, `21st ejemplos/`, `Stv Motions insumos/` (excluir con glob en Grep/Glob). Excepción: Task 4 puede leer `Stv Motions insumos/`.

## Reglas de almacenamiento (todo a archivo, no al hilo)

1. Cada subagente escribe su reporte completo en `<workspace>/task-N-report.md` y devuelve ≤5 líneas: status, commits, tests (1 línea), concerns.
2. Diffs para review: `scripts/review-package PLAN BASE HEAD` → pasar solo la ruta al reviewer.
3. Reviewer devuelve solo veredicto spec + calidad y hallazgos Critical/Important, una línea cada uno.
4. Ledger: una línea por evento (`Task N: complete (commits a..b, review clean)`, `Ruling: … — … — …`). Sin prosa.
5. Commit al cerrar cada task: el estado vive en git, no en el contexto.
6. Assets generados (Task 4): el agente guarda en `public/` y escribe la lista en `<workspace>/task-4-assets.md`; al hilo solo el conteo.

## Higiene de sesión

- Al terminar cada ola: actualizar ledger, commitear, y ejecutar `/compact` con foco "ledger + siguiente ola".
- Si el contexto supera ~60%: cerrar la ola en curso, `/clear`, y reabrir con esta misma orden. El ledger permite retomar sin perder nada.
- Un implementer a la vez; modelo explícito en cada dispatch (cheap para tasks con código completo en el brief, sonnet para integración, opus solo para review final).
- Narración: máximo una línea entre tool calls.
