import type { Locale } from '../lib/shared';
import type { Project } from '../lib/types';
import { placeholderCover, placeholderGallery } from './placeholders';

export const PROJECTS_PER_DISCIPLINE = 6;

export function placeholderProjects(locale: Locale, discipline: string): Project[] {
  return Array.from({ length: PROJECTS_PER_DISCIPLINE }, (_, i) => {
    const n = i + 1;
    const slug = `proyecto-${n}`;
    const pid = `${discipline}-${slug}`;
    const label = locale === 'es' ? 'Proyecto' : 'Project';
    return {
      slug,
      discipline,
      title: `${label} ${n}`,
      legend: locale === 'es' ? 'Descripción de ejemplo del proyecto.' : 'Sample project description.',
      cover: placeholderCover(pid),
      gallery: [1, 2, 3].map(g => placeholderGallery(pid, g)),
      links: []
    };
  });
}
