import type { Media } from './types';
import { placeholderImage, placeholderModel, placeholderPath } from '../data/placeholders';

const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');

/**
 * Returns `m` when valid for its kind; otherwise a placeholder. Never throws,
 * for any null/undefined/malformed input.
 * - image needs src; youtube needs id; video needs src; model needs src.
 * - youtube without id / video without src fall back to an image placeholder.
 * - missing poster is filled with an image placeholder path.
 */
export function withPlaceholder(m: Media | null | undefined, kind: Media['kind'], key: string): Media {
  const raw = (m && typeof m === 'object' ? m : {}) as Record<string, unknown>;
  const k = typeof raw.kind === 'string' ? raw.kind : kind;
  const poster = str(raw.poster) || placeholderPath('images', key);

  switch (k) {
    case 'image':
      if (str(raw.src)) return { kind: 'image', src: str(raw.src), alt: str(raw.alt) || key };
      break;
    case 'youtube':
      if (str(raw.id)) return { kind: 'youtube', id: str(raw.id), poster };
      return placeholderImage('images', key);
    case 'video':
      if (str(raw.src)) return { kind: 'video', src: str(raw.src), poster };
      return placeholderImage('images', key);
    case 'model':
      if (str(raw.src)) return { kind: 'model', src: str(raw.src) };
      break;
  }
  // Invalid or missing: placeholder of the requested kind (youtube/video -> image).
  return kind === 'model' ? placeholderModel(key) : placeholderImage('images', key);
}

export function isVideo(m: Media): m is Extract<Media, { kind: 'video' | 'youtube' }> {
  return m.kind === 'video' || m.kind === 'youtube';
}
