import type { Project } from '@/lib/types';
import { withPlaceholder } from '@/lib/media';
import { placeholderPath } from '@/data/placeholders';

/** One picture of the morph gallery (project detail). */
export interface Slide {
  src: string;
  /** Same-origin placeholder, swapped in by onImgError when `src` fails. */
  fallback: string;
  alt: string;
}

/** Gallery images become slides; a model shows its poster. Video and YouTube are
 *  not slides (they render with MediaView next to the gallery). */
export function toSlides(project: Project): Slide[] {
  const slides: Slide[] = [];
  project.gallery.forEach((media, i) => {
    const key = `${project.discipline}-${project.slug}-${i + 1}`;
    const fallback = placeholderPath('gallery', key);
    const alt = `${project.title} ${i + 1}`;
    const kind = media && typeof media === 'object' && 'kind' in media ? media.kind : 'image';
    if (kind === 'model') {
      slides.push({ src: placeholderPath('models', project.discipline), fallback, alt });
    } else if (kind === 'image') {
      const m = withPlaceholder(media, 'image', key, 'gallery');
      slides.push({ src: m.kind === 'image' ? m.src : fallback, fallback, alt });
    }
  });
  return slides;
}

/** Non-slide media of the gallery (video, YouTube), in order. */
export function nonSlideMedia(project: Project) {
  return project.gallery
    .map((media, i) => ({ media, i }))
    .filter(({ media }) => media && typeof media === 'object' && (media.kind === 'video' || media.kind === 'youtube'));
}

/** The gallery always loops. */
export const wrapIndex = (i: number, n: number): number => (n <= 0 ? 0 : ((i % n) + n) % n);

/** Quintic in-out: the dissolve starts and ends still, and hurries the middle. */
export const easeInOutQuint = (t: number): number => {
  const x = Math.min(Math.max(t, 0), 1);
  return x < 0.5 ? 16 * x ** 5 : 1 - (-2 * x + 2) ** 5 / 2;
};

/** `object-fit: cover` as a UV scale about the centre (both factors <= 1). */
export const coverScale = (canvasAspect: number, imgAspect: number): [number, number] =>
  canvasAspect > imgAspect ? [1, imgAspect / canvasAspect] : [canvasAspect / imgAspect, 1];

/** Drift direction follows the shortest way round, so last-to-first drifts forward. */
export const morphDirection = (from: number, to: number, n: number): 1 | -1 =>
  ((to - from + n) % n) * 2 <= n ? 1 : -1;

/** Horizontal swipe: >48px left is next (+1), right is previous (-1). */
export const swipeStep = (startX: number, endX: number): -1 | 0 | 1 => {
  const dx = endX - startX;
  if (Math.abs(dx) <= 48) return 0;
  return dx < 0 ? 1 : -1;
};
