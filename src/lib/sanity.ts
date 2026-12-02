import type { Locale } from './shared';
import type { Media, Project, Site } from './types';
import { withPlaceholder } from './media';
import { placeholderPath } from '../data/placeholders';
import { t } from '../i18n/ui';

// GROQ projections resolve assets to `{ asset: { url } }`. Everything is optional: CMS data may be incomplete.
type Loc = { es?: string; en?: string } | null;
type Img = { asset?: { url?: string | null } | null; alt?: string | null } | null;
type File = { asset?: { url?: string | null } | null } | null;
type Link = { label?: string; href?: string };

export type SanityProject = {
  discipline: string;
  slug: string;
  order?: number;
  title?: Loc;
  legend?: Loc;
  cover?: Img;
  gallery?: Img[] | null;
  youtubeId?: string | null;
  links?: Link[] | null;
};
export type SanityDisciplineMedia = { slug: string; card?: Img; model?: File };
export type SanitySite = {
  sectionTitles?: { about?: Loc; disciplines?: Loc; contact?: Loc } | null;
  aboutMedia?: { image?: Img; youtubeId?: string | null } | null;
  contact?: { email?: string | null; links?: Link[] | null } | null;
};

const loc = (v: Loc | undefined, l: Locale): string => (v && typeof v[l] === 'string' ? v[l]!.trim() : '');
const url = (v: Img | File | undefined): string => (typeof v?.asset?.url === 'string' ? v.asset.url : '');
const links = (v: Link[] | null | undefined) =>
  (Array.isArray(v) ? v : []).filter(x => x && x.label && x.href).map(x => ({ label: x.label!, href: x.href! }));
const image = (v: Img | undefined, key: string, category: string): Media =>
  withPlaceholder({ kind: 'image', src: url(v), alt: (v?.alt ?? '') || key }, 'image', key, category);

export function mapProject(doc: SanityProject, l: Locale): Project {
  const pid = `${doc.discipline}-${doc.slug}`;
  const gallery = Array.isArray(doc.gallery) ? doc.gallery : [];
  const yt = typeof doc.youtubeId === 'string' ? doc.youtubeId.trim() : '';
  return {
    slug: doc.slug,
    discipline: doc.discipline,
    title: loc(doc.title, l),
    legend: loc(doc.legend, l),
    cover: image(doc.cover, pid, 'projects'),
    gallery: gallery.map((g, i) => image(g, `${pid}-${i + 1}`, 'gallery')),
    ...(yt ? { video: { kind: 'youtube' as const, id: yt, poster: placeholderPath('projects', pid) } } : {}),
    links: links(doc.links)
  };
}

export function mapProjects(docs: SanityProject[], l: Locale, discipline: string): Project[] {
  return docs
    .filter(d => d.discipline === discipline)
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
    .map(d => mapProject(d, l));
}

export function mapDisciplineMedia(doc: SanityDisciplineMedia, _l: Locale): { slug: string; card: Media; model: Media } {
  return {
    slug: doc.slug,
    card: image(doc.card, doc.slug, 'cards'),
    model: withPlaceholder({ kind: 'model', src: url(doc.model) }, 'model', doc.slug, 'models')
  };
}

export function mapSite(doc: SanitySite, l: Locale, base?: Site): Site {
  const st = doc.sectionTitles ?? {};
  const pick = (k: 'about' | 'disciplines' | 'contact') => loc(st[k], l) || base?.sectionTitles[k] || t(l, `nav.${k}`);
  const yt = typeof doc.aboutMedia?.youtubeId === 'string' ? doc.aboutMedia.youtubeId.trim() : '';
  const aboutImg = url(doc.aboutMedia?.image);
  const media: Media = yt
    ? { kind: 'youtube', id: yt, poster: '/placeholders/about/reel.webp' }
    : aboutImg
      ? image(doc.aboutMedia?.image, 'about', 'about')
      : base?.about.media ?? withPlaceholder(null, 'image', 'reel', 'about');
  const sectionTitles = { about: pick('about'), disciplines: pick('disciplines'), contact: pick('contact') };
  return {
    sectionTitles,
    about: { title: sectionTitles.about, body: base?.about.body ?? '', media },
    contact: {
      email: doc.contact?.email || base?.contact.email || '',
      links: doc.contact ? links(doc.contact.links) : base?.contact.links ?? []
    }
  };
}

export const sanityEnabled = (): boolean =>
  !!(import.meta.env.SANITY_PROJECT_ID && import.meta.env.SANITY_DATASET);

// Build-time only (SSG): plain GROQ HTTP API, CDN, no client dependency.
export async function sanityFetch<T>(query: string): Promise<T> {
  const { SANITY_PROJECT_ID: id, SANITY_DATASET: ds } = import.meta.env;
  const res = await fetch(`https://${id}.apicdn.sanity.io/v2024-01-01/data/query/${ds}?query=${encodeURIComponent(query)}`);
  if (!res.ok) throw new Error(`Sanity ${res.status}`);
  return ((await res.json()) as { result: T }).result;
}

const IMG = '{ "asset": asset->{ url }, alt }';
export const QUERIES = {
  site: `*[_type=="siteSettings"][0]{ sectionTitles, aboutMedia{ "image": image${IMG}, youtubeId }, contact }`,
  disciplines: `*[_type=="disciplineMedia"]{ slug, "card": card${IMG}, "model": model{ "asset": asset->{ url } } }`,
  projects: `*[_type=="project"]|order(order asc){ discipline, "slug": slug.current, order, title, legend, "cover": cover${IMG}, "gallery": gallery[]${IMG}, youtubeId, links }`
};
