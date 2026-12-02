import { defineField, defineType } from 'sanity';
import { DISCIPLINES } from './common';

export default defineType({
  name: 'disciplineMedia',
  title: 'Discipline media',
  type: 'document',
  fields: [
    defineField({ name: 'slug', title: 'Discipline', type: 'string', options: { list: DISCIPLINES }, validation: r => r.required() }),
    defineField({ name: 'card', title: 'Card image', type: 'image' }),
    defineField({ name: 'model', title: '3D model (.glb)', type: 'file', options: { accept: '.glb' } })
  ]
});
