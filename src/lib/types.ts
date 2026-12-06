import type { Locale } from './shared';

export type Pattern = 'endless' | 'helix' | 'wheel' | 'halo';

export type Media =
  | { kind: 'image'; src: string; alt: string }
  | { kind: 'youtube'; id: string; poster: string }
  | { kind: 'video'; src: string; poster: string }
  | { kind: 'model'; src: string };

export type Discipline = {
  slug: string;
  pattern: Pattern;
  name: string;
  legend: string;
  stats: { label: string; value: string }[];
  skills: string[];
  card: Media;
  model: Media;
};

export type Project = {
  slug: string;
  discipline: string;
  title: string;
  legend: string;
  cover: Media;
  gallery: Media[];
  video?: Media;
  links: { label: string; href: string }[];
};

export type Site = {
  sectionTitles: Record<'about' | 'disciplines' | 'contact', string>;
  about: { title: string; body: string; media: Media };
  contact: { email: string; links: { label: string; href: string }[] };
};