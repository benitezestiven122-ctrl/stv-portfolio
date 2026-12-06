import { describe, it, expect } from 'vitest';
import { mapProject, mapProjects, mapDisciplineMedia, mapSite } from '../../src/lib/sanity';

const img = (url?: string) => ({ asset: url ? { url } : undefined });

const doc = {
  discipline: 'motion',
  slug: 'reel',
  order: 2,
  title: { es: 'Reel', en: 'Showreel' },
  legend: { es: 'Leyenda', en: 'Legend' },
  cover: img('https://cdn.sanity.io/c.jpg'),
  gallery: [img('https://cdn.sanity.io/g1.jpg'), img(undefined)],
  youtubeId: 'abc123',
  links: [{ label: 'Web', href: 'https://x.com' }]
};

describe('mapProject', () => {
  it('uses the requested locale', () => {
    expect(mapProject(doc, 'es').title).toBe('Reel');
    expect(mapProject(doc, 'en').title).toBe('Showreel');
    expect(mapProject(doc, 'en').legend).toBe('Legend');
  });
  it('maps cover and gallery, missing asset -> placeholder', () => {
    const p = mapProject(doc, 'es');
    expect(p.cover).toMatchObject({ kind: 'image', src: 'https://cdn.sanity.io/c.jpg' });
    expect(p.gallery[0]).toMatchObject({ src: 'https://cdn.sanity.io/g1.jpg' });
    expect(p.gallery[1]).toMatchObject({ kind: 'image', src: '/placeholders/gallery/motion-reel-2.webp' });
    const bad = mapProject({ ...doc, cover: null }, 'es');
    expect(bad.cover).toMatchObject({ src: '/placeholders/projects/motion-reel.webp' });
  });
  it('youtubeId present -> video, empty/missing -> none', () => {
    expect(mapProject(doc, 'es').video).toMatchObject({ kind: 'youtube', id: 'abc123' });
    expect(mapProject({ ...doc, youtubeId: '' }, 'es').video).toBeUndefined();
    expect(mapProject({ ...doc, youtubeId: undefined }, 'es').video).toBeUndefined();
  });
  it('tolerates missing optional fields', () => {
    const p = mapProject({ discipline: 'vj', slug: 's' }, 'es');
    expect(p.links).toEqual([]);
    expect(p.title).toBe('');
  });
});

describe('mapProjects', () => {
  it('sorts by order and filters by discipline', () => {
    const docs = [
      { ...doc, slug: 'b', order: 2 },
      { ...doc, slug: 'a', order: 1 },
      { ...doc, slug: 'x', order: 0, discipline: 'vj' }
    ];
    expect(mapProjects(docs, 'es', 'motion').map(p => p.slug)).toEqual(['a', 'b']);
  });
});

describe('mapDisciplineMedia', () => {
  it('maps card and model', () => {
    const m = mapDisciplineMedia({ slug: 'motion', card: img('https://c/x.jpg'), model: { asset: { url: 'https://c/m.glb' } } }, 'es');
    expect(m.card).toMatchObject({ src: 'https://c/x.jpg' });
    expect(m.model).toEqual({ kind: 'model', src: 'https://c/m.glb' });
  });
  it('missing -> placeholders', () => {
    const m = mapDisciplineMedia({ slug: 'motion' }, 'en');
    expect(m.card).toMatchObject({ src: '/placeholders/cards/motion.webp' });
    expect(m.model).toEqual({ kind: 'model', src: '' });
  });
});

describe('mapSite', () => {
  const site = {
    sectionTitles: { about: { es: 'Sobre mí', en: 'About' }, disciplines: { es: 'D', en: 'Disc' }, contact: { es: 'C', en: 'Contact' } },
    aboutMedia: { youtubeId: 'yt1' },
    contact: { email: 'a@b.c', links: [{ label: 'IG', href: 'https://ig' }] }
  };
  it('picks locale titles and contact', () => {
    const s = mapSite(site, 'en');
    expect(s.sectionTitles).toEqual({ about: 'About', disciplines: 'Disc', contact: 'Contact' });
    expect(s.contact.email).toBe('a@b.c');
    expect(s.about.media).toMatchObject({ kind: 'youtube', id: 'yt1' });
  });
  it('about image, and empty media -> placeholder', () => {
    expect(mapSite({ ...site, aboutMedia: { image: img('https://c/a.jpg') } }, 'es').about.media).toMatchObject({ kind: 'image', src: 'https://c/a.jpg' });
    expect(mapSite({ ...site, aboutMedia: { youtubeId: '' } }, 'es').about.media.kind).toBe('image');
    expect(mapSite({}, 'es').sectionTitles.about).toBeTruthy();
  });
});
