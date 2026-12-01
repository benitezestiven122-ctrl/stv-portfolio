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

// Task 4 generates only .webp images, so no .glb exists. A model placeholder is a
// typed `model` with an EMPTY src: the 3D layer must treat src === '' as "missing"
// and render the poster image at placeholderPath('models', slug) instead.
export function placeholderModel(_slug: string): Media {
  return { kind: 'model', src: '' };
}

export function placeholderCover(projectSlug: string): Media {
  return placeholderImage('projects', projectSlug);
}

export function placeholderGallery(projectSlug: string, n: number): Media {
  return placeholderImage('gallery', `${projectSlug}-${n}`);
}
