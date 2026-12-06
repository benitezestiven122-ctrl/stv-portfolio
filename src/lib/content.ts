import type { Locale } from './shared';
import type { Discipline, Project, Site } from './types';
import { disciplineDefs } from '../data/disciplines';
import { placeholderProjects } from '../data/projects';
import { placeholderCard, placeholderModel } from '../data/placeholders';
import { withPlaceholder } from './media';
import { t } from '../i18n/ui';
import {
  QUERIES, mapDisciplineMedia, mapProjects, mapSite, sanityEnabled, sanityFetch,
  type SanityDisciplineMedia, type SanityProject, type SanitySite
} from './sanity';

// Without SANITY_PROJECT_ID/SANITY_DATASET everything is placeholder, no network.
// With them, Sanity (build-time fetch) overlays media/titles; media always passes through withPlaceholder.
const cache = new Map<string, Promise<unknown>>();
const once = <T>(k: string, q: string) => (cache.get(k) ?? cache.set(k, sanityFetch<T>(q)).get(k)) as Promise<T>;

export async function getSite(l: Locale): Promise<Site> {
  const base = placeholderSite(l);
  if (!sanityEnabled()) return base;
  const doc = await once<SanitySite | null>('site', QUERIES.site);
  return doc ? mapSite(doc, l, base) : base;
}

function placeholderSite(l: Locale): Site {
  return {
    sectionTitles: {
      about: t(l, 'nav.about'),
      disciplines: t(l, 'nav.disciplines'),
      contact: t(l, 'nav.contact')
    },
    about: {
      title: t(l, 'nav.about'),
      body: l === 'es'
        ? 'Texto de ejemplo: aquí irá la presentación del estudio.'
        : 'Sample text: the studio introduction will go here.',
      media: withPlaceholder({ kind: 'video', src: '/placeholders/about/reel.mp4', poster: '/placeholders/about/reel.webp' }, 'video', 'reel', 'about')
    },
    contact: { email: 'hola@example.com', links: [
      { label: 'Instagram', href: 'https://instagram.com/example' },
      { label: 'LinkedIn', href: 'https://linkedin.com/in/example' },
      { label: 'Workana', href: 'https://www.workana.com/freelancer/example' }
    ] }
  };
}

export async function getDisciplines(l: Locale): Promise<Discipline[]> {
  const docs = sanityEnabled() ? (await once<SanityDisciplineMedia[] | null>('disciplines', QUERIES.disciplines)) ?? [] : [];
  return disciplineDefs.map(d => {
    const m = docs.find(x => x.slug === d.slug);
    const cms = m ? mapDisciplineMedia(m, l) : null;
    return {
    slug: d.slug,
    pattern: d.pattern,
    name: d.name[l],
    legend: d.legend[l],
    stats: d.stats[l],
    skills: d.skills,
    card: cms?.card ?? withPlaceholder(placeholderCard(d.slug), 'image', d.slug, 'cards'),
    model: cms?.model ?? withPlaceholder(placeholderModel(d.slug), 'model', d.slug, 'models')
    };
  });
}

export async function getProjects(l: Locale, discipline: string): Promise<Project[]> {
  if (!disciplineDefs.some(d => d.slug === discipline)) return [];
  if (!sanityEnabled()) return placeholderProjects(l, discipline);
  const docs = (await once<SanityProject[] | null>('projects', QUERIES.projects)) ?? [];
  const mapped = mapProjects(docs, l, discipline);
  return mapped.length ? mapped : placeholderProjects(l, discipline);
}

export async function getProject(l: Locale, discipline: string, slug: string): Promise<Project | null> {
  return (await getProjects(l, discipline)).find(p => p.slug === slug) ?? null;
}

export { withPlaceholder };
