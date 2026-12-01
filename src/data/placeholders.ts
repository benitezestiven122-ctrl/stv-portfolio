import type { Media } from '../lib/types';

// Path convention (Task 4 generates these files): /placeholders/<categoria>/<key>.webp
export function placeholderPath(category: string, key: string, ext = 'webp'): string {
  return `/placeholders/${category}/${key}.${ext}`;
}

export function placeholderImage(category: string, key: string): Media {
  return { kind: 'image', src: placeholderPath(category, key), alt: key };
}

export function placeholderCard(slug: string): Media {
  return placeholderImage('cards', slug);
}

export function placeholderModel(slug: string): Media {
  return { kind: 'model', src: placeholderPath('models', slug, 'glb') };
}

export function placeholderCover(projectSlug: string): Media {
  return placeholderImage('projects', projectSlug);
}

export function placeholderGallery(projectSlug: string, n: number): Media {
  return placeholderImage('gallery', `${projectSlug}-${n}`);
}
