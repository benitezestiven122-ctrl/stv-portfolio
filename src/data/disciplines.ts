import type { Locale } from '../lib/shared';
import type { Pattern } from '../lib/types';

export type DisciplineDef = {
  slug: string;
  pattern: Pattern;
  name: Record<Locale, string>;
  legend: Record<Locale, string>;
  stats: Record<Locale, { label: string; value: string }[]>;
  skills: string[];
};

const stats = (es: [string, string][], en: [string, string][]) => ({
  es: es.map(([label, value]) => ({ label, value })),
  en: en.map(([label, value]) => ({ label, value }))
});

// Order = hierarchy (selector, navbar, pages, Sanity). Name, legend, stats and skills live in code (not CMS). Placeholder copy.
export const DISCIPLINE_ORDER = ['motion', 'vj', 'ilustracion', 'desarrollo'] as const;

export const disciplineDefs: DisciplineDef[] = [
  {
    slug: 'motion', pattern: 'endless',
    name: { es: 'Motion y audiovisual', en: 'Motion & audiovisual' },
    legend: { es: 'Piezas en movimiento: 3D, 2D y motion graphics.', en: 'Moving pieces: 3D, 2D and motion graphics.' },
    stats: stats([['Proyectos', '6'], ['Cuadros', '60 fps']], [['Projects', '6'], ['Frames', '60 fps']]),
    skills: ['Blender', 'After Effects', 'Cinema 4D']
  },
  {
    slug: 'vj', pattern: 'helix',
    name: { es: 'VJ', en: 'VJ' },
    legend: { es: 'Visuales en vivo para música y eventos.', en: 'Live visuals for music and events.' },
    stats: stats([['Proyectos', '6'], ['Modo', 'En vivo']], [['Projects', '6'], ['Mode', 'Live']]),
    skills: ['Resolume', 'TouchDesigner', 'Notch']
  },
  {
    slug: 'ilustracion', pattern: 'wheel',
    name: { es: 'Ilustración', en: 'Illustration' },
    legend: { es: 'Imagen fija con carácter propio.', en: 'Still images with their own character.' },
    stats: stats([['Proyectos', '6'], ['Formato', 'Digital']], [['Projects', '6'], ['Format', 'Digital']]),
    skills: ['Procreate', 'Photoshop', 'Illustrator']
  },
  {
    slug: 'desarrollo', pattern: 'halo',
    name: { es: 'Desarrollo', en: 'Development' },
    legend: { es: 'Diseño y desarrollo web rápido, accesible y a medida.', en: 'Fast, accessible, custom web design and development.' },
    stats: stats([['Proyectos', '6'], ['Stack', 'Astro']], [['Projects', '6'], ['Stack', 'Astro']]),
    skills: ['Astro', 'TypeScript', 'three.js']
  }
];
