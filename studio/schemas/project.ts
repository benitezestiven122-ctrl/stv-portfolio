import { defineField, defineType } from 'sanity';
import { DISCIPLINES, localized } from './common';

export default defineType({
  name: 'project',
  title: 'Project',
  type: 'document',
  fields: [
    defineField({ name: 'discipline', title: 'Discipline', type: 'string', options: { list: DISCIPLINES }, validation: r => r.required() }),
    defineField({ name: 'slug', title: 'Slug', type: 'slug', options: { source: 'title.es' }, validation: r => r.required() }),
    defineField({ name: 'order', title: 'Order', type: 'number' }),
    localized('title', 'Title'),
    localized('legend', 'Legend'),
    defineField({ name: 'cover', title: 'Cover', type: 'image' }),
    defineField({ name: 'gallery', title: 'Gallery', type: 'array', of: [{ type: 'image' }] }),
    defineField({ name: 'youtubeId', title: 'YouTube ID', type: 'string' }),
    defineField({
      name: 'links', title: 'Links', type: 'array',
      of: [{ type: 'object', fields: [
        defineField({ name: 'label', title: 'Label', type: 'string' }),
        defineField({ name: 'href', title: 'URL', type: 'url' })
      ] }]
    })
  ]
});
