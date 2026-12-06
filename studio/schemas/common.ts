import { defineField } from 'sanity';

export const DISCIPLINES = [
  { title: 'Motion y audiovisual', value: 'motion' },
  { title: 'VJ', value: 'vj' },
  { title: 'Ilustración', value: 'ilustracion' },
  { title: 'Desarrollo', value: 'desarrollo' }
];

export const localized = (name: string, title: string) =>
  defineField({
    name, title, type: 'object',
    fields: [
      defineField({ name: 'es', title: 'Español', type: 'string' }),
      defineField({ name: 'en', title: 'English', type: 'string' })
    ]
  });
