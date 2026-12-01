import type { Locale } from '../lib/shared';
import type { Group } from '../lib/types';

export type DisciplineDef = {
  slug: string;
  group: Group;
  name: Record<Locale, string>;
  legend: Record<Locale, string>;
  stats: Record<Locale, { label: string; value: string }[]>;
  skills: string[];
};

const stats = (es: [string, string][], en: [string, string][]) => ({
  es: es.map(([label, value]) => ({ label, value })),
  en: en.map(([label, value]) => ({ label, value }))
});

// Name, legend, stats and skills live in code (not CMS). Placeholder copy for phase 1.
export const disciplineDefs: DisciplineDef[] = [
  {
    slug: '3d', group: 'audiovisual',
    name: { es: 'Modelado 3D', en: '3D Modeling' },
    legend: { es: 'Objetos y escenas en tres dimensiones.', en: 'Objects and scenes in three dimensions.' },
    stats: stats([['Proyectos', '4'], ['Motor', 'Blender']], [['Projects', '4'], ['Engine', 'Blender']]),
    skills: ['Blender', 'Substance', 'Cycles']
  },
  {
    slug: 'ilustracion', group: 'static',
    name: { es: 'Ilustración', en: 'Illustration' },
    legend: { es: 'Imagen fija con carácter propio.', en: 'Still images with their own character.' },
    stats: stats([['Proyectos', '4'], ['Formato', 'Digital']], [['Projects', '4'], ['Format', 'Digital']]),
    skills: ['Procreate', 'Photoshop', 'Illustrator']
  },
  {
    slug: 'motion', group: 'audiovisual',
    name: { es: 'Motion Graphics', en: 'Motion Graphics' },
    legend: { es: 'Gráficos en movimiento para pantalla.', en: 'Moving graphics for screens.' },
    stats: stats([['Proyectos', '4'], ['Cuadros', '60 fps']], [['Projects', '4'], ['Frames', '60 fps']]),
    skills: ['After Effects', 'Cinema 4D', 'Premiere']
  },
  {
    slug: 'vj', group: 'audiovisual',
    name: { es: 'VJ', en: 'VJ' },
    legend: { es: 'Visuales en vivo para música y eventos.', en: 'Live visuals for music and events.' },
    stats: stats([['Proyectos', '4'], ['Modo', 'En vivo']], [['Projects', '4'], ['Mode', 'Live']]),
    skills: ['Resolume', 'TouchDesigner', 'Notch']
  },
  {
    slug: 'diseno-web', group: 'web',
    name: { es: 'Diseño web', en: 'Web Design' },
    legend: { es: 'Interfaces claras y con identidad.', en: 'Clear interfaces with identity.' },
    stats: stats([['Proyectos', '4'], ['Enfoque', 'UI/UX']], [['Projects', '4'], ['Focus', 'UI/UX']]),
    skills: ['Figma', 'Prototipado', 'Sistemas de diseño']
  },
  {
    slug: 'desarrollo-web', group: 'web',
    name: { es: 'Desarrollo web', en: 'Web Development' },
    legend: { es: 'Sitios rápidos, accesibles y a medida.', en: 'Fast, accessible, custom-built sites.' },
    stats: stats([['Proyectos', '4'], ['Stack', 'Astro']], [['Projects', '4'], ['Stack', 'Astro']]),
    skills: ['Astro', 'TypeScript', 'three.js']
  }
];
