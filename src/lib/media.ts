import type { Media } from './types';
import { placeholderImage, placeholderModel, placeholderPath } from '../data/placeholders';

const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');

/**
 * Returns `m` when valid for the REQUESTED slot kind; otherwise a placeholder.
 * Never throws, for any null/undefined/malformed input.
 * - The slot `kind` wins: a CMS media of a different kind falls back to the slot's placeholder.
 * - image needs src; youtube needs id; video needs src; model needs src.
 * - youtube without id / video without src fall back to an image placeholder.
 * - model fallback is `{kind:'model', src:''}` (no .glb is generated; 3D layer treats '' as missing).
 * - `category` is the placeholders folder (/placeholders/<category>/<key>.webp); defaults
 *   to 'models' for model slots and 'cards' otherwise.
 */
export function withPlaceholder(
  m: Media | null | undefined,
  kind: Media['kind'],
  key: string,
  category?: string
): Media {
  const raw = (m && typeof m === 'object' ? m : {}) as Record<string, unknown>;
  const cat = category ?? (kind === 'model' ? 'models' : 'cards');
  const poster = str(raw.poster) || placeholderPath(cat, key);

  if (raw.kind === kind) {
    switch (kind) {
      case 'image':
        if (str(raw.src)) return { kind: 'image', src: str(raw.src), alt: str(raw.alt) || key };
        break;
      case 'youtube':
        if (str(raw.id)) return { kind: 'youtube', id: str(raw.id), poster };
        break;
      case 'video':
        if (str(raw.src)) return { kind: 'video', src: str(raw.src), poster };
        break;
      case 'model':
        if (str(raw.src)) return { kind: 'model', src: str(raw.src) };
        break;
    }
  }
  return kind === 'model' ? placeholderModel(key) : placeholderImage(cat, key);
}

export function isVideo(m: Media): m is Extract<Media, { kind: 'video' | 'youtube' }> {
  return m.kind === 'video' || m.kind === 'youtube';
}
