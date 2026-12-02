import { defineField } from 'sanity';

export const DISCIPLINES = [
  { title: 'Modelado 3D', value: '3d' },
  { title: 'Ilustración', value: 'ilustracion' },
  { title: 'Motion Graphics', value: 'motion' },
  { title: 'VJ', value: 'vj' },
  { title: 'Diseño web', value: 'diseno-web' },
  { title: 'Desarrollo web', value: 'desarrollo-web' }
];

export const localized = (name: string, title: string) =>
  defineField({
    name, title, type: 'object',
    fields: [
      defineField({ name: 'es', title: 'Español', type: 'string' }),
      defineField({ name: 'en', title: 'English', type: 'string' })
    ]
  });
