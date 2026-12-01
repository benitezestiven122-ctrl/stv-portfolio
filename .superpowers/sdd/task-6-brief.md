# Task 6: Intro — generador de la estación (lógica pura)

**File location:** `docs/superpowers/plans/2026-12-01-fase1-portafolio.md` - Task 6 section

## Objective
Create the pure logic for generating the VJ station layout (monitors, cables, consoles, etc.) without WebGL dependencies.

## Files
- Create: `src/components/intro/station/layout.ts`, `src/components/intro/station/cables.ts`, `src/components/intro/station/rng.ts`, `tests/unit/station.test.ts`

## Interfaces
- Consumes: `Quality` from `src/lib/shared.ts` (Task 1)
- Produces:
  - `type Channel = 'static'|'abstract'|'ascii'|'vector'|'span'`
  - `type MonitorSpec = { id: string; position: [number,number,number]; rotationY: number; size: [number,number]; style: 'tube'|'pc'|'arm'|'double'; channel: Channel; spanGroup?: number }`
  - `type ConsoleSpec = { position: [number,number,number]; rotationY: number; width: number; keys: number; faders: number; knobs: number; antennas: number }`
  - `type Station = { focus: [number,number,number]; chair: { position: [number,number,number]; height: number }; aquarium: MonitorSpec; monitors: MonitorSpec[]; consoles: ConsoleSpec[]; cables: [number,number,number][][] }`
  - `generateStation(seed: number, quality: Quality): Station`
  - `spanRect(group: MonitorSpec[]): { min: [number,number]; max: [number,number] }` (common rectangle in projection plane toward `focus`)

## Tests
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

## Steps
1. Create test file with above tests
2. Run vitest → FAIL
3. Implement:
   - Monitors in amphitheater (3-5 rows in arc, increasing radius with height) toward `focus`
   - Aquarium centered behind chair
   - Consoles in arc below
   - Cables with control points falling by gravity between two anchors (approximate catenary) plus some hanging from ceiling
   - `rng.ts` = mulberry32
4. Run vitest → PASS
5. Commit

## Report file
`.superpowers/sdd/task-6-report.md`