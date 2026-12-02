import { defineConfig } from 'sanity';
import { structureTool } from 'sanity/structure';
import siteSettings from './schemas/siteSettings';
import disciplineMedia from './schemas/disciplineMedia';
import project from './schemas/project';

// Fill in with the IDs of your Sanity project (free plan). Media and titles only.
export default defineConfig({
  name: 'portfolio',
  title: 'Portfolio',
  projectId: process.env.SANITY_STUDIO_PROJECT_ID ?? '',
  dataset: process.env.SANITY_STUDIO_DATASET ?? 'production',
  plugins: [structureTool()],
  schema: { types: [siteSettings, disciplineMedia, project] }
});
