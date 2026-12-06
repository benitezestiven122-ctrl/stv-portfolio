import type { Locale } from '@/lib/shared';
import type { Media, Project } from '@/lib/types';
import { placeholderPath } from '@/data/placeholders';

/** What every discipline component (Endless, Helix, Wheel, Halo) receives. */
export interface DisciplineItem {
  slug: string;
  /** Cover URL (Sanity or local). May fail to load: use `fallback` then. */
  image: string;
  /** Local placeholder, always same-origin (safe for WebGL textures). */
  fallback: string;
  title: string;
  legend: string;
  href: string;
}

function coverSrc(cover: Media | null | undefined): string {
  if (!cover || typeof cover !== 'object') return '';
  if (cover.kind === 'image') return cover.src || '';
  if (cover.kind === 'video' || cover.kind === 'youtube') return cover.poster || '';
  return '';
}

export function toItems(projects: Project[], locale: Locale, discipline: string): DisciplineItem[] {
  return projects.map((p) => {
    const fallback = placeholderPath('projects', `${discipline}-${p.slug}`);
    return {
      slug: p.slug,
      image: coverSrc(p.cover) || fallback,
      fallback,
      title: p.title,
      legend: p.legend,
      href: `/${locale}/${discipline}/${p.slug}/`,
    };
  });
}
