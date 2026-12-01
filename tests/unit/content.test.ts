import { describe, expect, test } from 'vitest';
import { getDisciplines, getProjects, getProject, getSite } from '../../src/lib/content';
import { withPlaceholder } from '../../src/lib/media';

describe('content layer', () => {
  test('sin SANITY_PROJECT_ID usa placeholders: 6 disciplinas en orden', async () => {
    const d = await getDisciplines('es');
    expect(d.map(x => x.slug)).toEqual(['3d', 'ilustracion', 'motion', 'vj', 'diseno-web', 'desarrollo-web']);
    expect(d.find(x => x.slug === 'vj')!.group).toBe('audiovisual');
    expect(d.find(x => x.slug === 'ilustracion')!.group).toBe('static');
    expect(d.find(x => x.slug === 'diseno-web')!.group).toBe('web');
  });

  test('cada disciplina tiene 4 proyectos placeholder', async () => {
    expect(await getProjects('en', '3d')).toHaveLength(4);
    for (const d of await getDisciplines('es')) expect(await getProjects('es', d.slug)).toHaveLength(4);
  });

  test('getProject inexistente devuelve null', async () => {
    expect(await getProject('es', '3d', 'no-existe')).toBeNull();
    expect((await getProject('es', '3d', 'proyecto-1'))!.discipline).toBe('3d');
  });

  test('getSite devuelve titulos distintos por idioma', async () => {
    expect((await getSite('es')).sectionTitles.about).not.toBe((await getSite('en')).sectionTitles.about);
  });

  test('withPlaceholder reemplaza imagen sin src', () => {
    expect(withPlaceholder({ kind: 'image', src: '', alt: '' }, 'image', '3d-card').kind).toBe('image');
    expect((withPlaceholder(undefined, 'image', '3d-card') as any).src).toMatch(/^\/placeholders\//);
  });

  test('youtube sin id cae a imagen placeholder', () => {
    expect(withPlaceholder({ kind: 'youtube', id: '', poster: '' }, 'youtube', 'x').kind).toBe('image');
  });

  test('video sin src cae a imagen placeholder', () => {
    expect(withPlaceholder({ kind: 'video', src: '', poster: '' }, 'video', 'x').kind).toBe('image');
  });

  test('model placeholder es .glb, no .webp', () => {
    const m = withPlaceholder(null, 'model', 'x') as any;
    expect(m.kind).toBe('model');
    expect(m.src).toMatch(/\.glb$/);
  });

  test('path de placeholder no duplica la key', () => {
    const src = (withPlaceholder(null, 'image', 'abc') as any).src as string;
    expect(src).toBe('/placeholders/images/abc.webp');
  });

  test('withPlaceholder no lanza con null/undefined/campos nulos', () => {
    const bad: any[] = [null, undefined, {}, { kind: 'image' }, { kind: 'image', src: null }, { kind: 'youtube', id: null },
      { kind: 'video', src: undefined }, { kind: 'model', src: null }, { kind: 'zzz' }, 'str', 42];
    for (const kind of ['image', 'youtube', 'video', 'model'] as const)
      for (const b of bad) expect(() => withPlaceholder(b, kind, 'k')).not.toThrow();
  });

  test('media valido se conserva; poster faltante se completa', () => {
    expect(withPlaceholder({ kind: 'image', src: '/a.png', alt: 'a' }, 'image', 'k')).toEqual({ kind: 'image', src: '/a.png', alt: 'a' });
    const y = withPlaceholder({ kind: 'youtube', id: 'abc', poster: '' }, 'youtube', 'k') as any;
    expect(y.kind).toBe('youtube');
    expect(y.poster).toMatch(/^\/placeholders\/.*\.webp$/);
  });

  test('sin texto tematico GTA en placeholders', async () => {
    const txt = JSON.stringify([await getDisciplines('es'), await getDisciplines('en'), await getProjects('es', 'vj'), await getSite('en')]);
    expect(txt).not.toMatch(/helicopter|police|wanted|money|bay|palm/i);
  });
});
