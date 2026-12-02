import { defineField, defineType } from 'sanity';
import { localized } from './common';

export default defineType({
  name: 'siteSettings',
  title: 'Site settings',
  type: 'document',
  fields: [
    defineField({
      name: 'sectionTitles', title: 'Section titles', type: 'object',
      fields: [localized('about', 'About'), localized('disciplines', 'Disciplines'), localized('contact', 'Contact')]
    }),
    defineField({
      name: 'aboutMedia', title: 'About media (image or YouTube)', type: 'object',
      fields: [
        defineField({ name: 'image', title: 'Image', type: 'image' }),
        defineField({ name: 'youtubeId', title: 'YouTube ID', type: 'string' })
      ]
    }),
    defineField({ name: 'logoModel', title: 'Logo model (.glb)', type: 'file', options: { accept: '.glb' } }),
    defineField({
      name: 'contact', title: 'Contact', type: 'object',
      fields: [
        defineField({ name: 'email', title: 'Email', type: 'string' }),
        defineField({
          name: 'links', title: 'Links', type: 'array',
          of: [{ type: 'object', fields: [
            defineField({ name: 'label', title: 'Label', type: 'string' }),
            defineField({ name: 'href', title: 'URL', type: 'url' })
          ] }]
        })
      ]
    })
  ]
});
