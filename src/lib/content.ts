import type { Locale } from './shared';
import type { Discipline, Project, Site } from './types';
import { disciplineDefs } from '../data/disciplines';
import { placeholderProjects } from '../data/projects';
import { placeholderCard, placeholderModel } from '../data/placeholders';
import { withPlaceholder } from './media';
import { t } from '../i18n/ui';

// Phase 1: no CMS yet. Without SANITY_PROJECT_ID everything is placeholder, no network.
// Sanity fetching will plug in here later; media always passes through withPlaceholder.
export async function getSite(l: Locale): Promise<Site> {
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
  return disciplineDefs.map(d => ({
    slug: d.slug,
    group: d.group,
    name: d.name[l],
    legend: d.legend[l],
    stats: d.stats[l],
    skills: d.skills,
    card: withPlaceholder(placeholderCard(d.slug), 'image', d.slug, 'cards'),
    model: withPlaceholder(placeholderModel(d.slug), 'model', d.slug, 'models')
  }));
}

export async function getProjects(l: Locale, discipline: string): Promise<Project[]> {
  if (!disciplineDefs.some(d => d.slug === discipline)) return [];
  return placeholderProjects(l, discipline);
}

export async function getProject(l: Locale, discipline: string, slug: string): Promise<Project | null> {
  return (await getProjects(l, discipline)).find(p => p.slug === slug) ?? null;
}

export { withPlaceholder };
