# Task 3: Capa de contenido con placeholders

**File location:** `docs/superpowers/plans/2026-12-01-fase1-portafolio.md` - Task 3 section

## Objective
Create content layer types and placeholder content loading functions.

## Files
- Create: `src/lib/types.ts`, `src/data/disciplines.ts`, `src/data/placeholders.ts`, `src/lib/media.ts`, `src/lib/content.ts`
- Create: `tests/unit/content.test.ts`

## Interfaces
- Produces:
  - `type Group = 'audiovisual'|'static'|'web'`
  - `type Media = { kind: 'image'; src: string; alt: string } | { kind: 'youtube'; id: string; poster: string } | { kind: 'video'; src: string; poster: string } | { kind: 'model'; src: string }`
  - `type Discipline = { slug: string; group: Group; name: string; legend: string; stats: {label: string; value: string}[]; skills: string[]; card: Media; model: Media }`
  - `type Project = { slug: string; discipline: string; title: string; legend: string; cover: Media; gallery: Media[]; video?: Media; links: {label: string; href: string}[] }`
  - `type Site = { sectionTitles: Record<'about'|'disciplines'|'contact', string>; about: { title: string; body: string; media: Media }; contact: { email: string; links: {label: string; href: string}[] } }`
  - `withPlaceholder(m: Media | null | undefined, kind: Media['kind'], key: string): Media`
  - `getSite(l: Locale): Promise<Site>`, `getDisciplines(l): Promise<Discipline[]>`, `getProjects(l, discipline: string): Promise<Project[]>`, `getProject(l, discipline, slug): Promise<Project | null>`

## Tests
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

## Steps
1. Create test file
2. Run vitest → FAIL
3. Implement types, placeholders, and content functions
4. Run vitest → PASS
5. Commit

## Report file
`.superpowers/sdd/task-3-report.md`