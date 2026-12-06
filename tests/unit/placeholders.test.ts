import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import sharp from 'sharp';
import { disciplineDefs } from '../../src/data/disciplines';
import { PROJECTS_PER_DISCIPLINE } from '../../src/data/projects';

const root = resolve(__dirname, '../..');
const pub = resolve(root, 'public/placeholders');
const manifest: { file: string; width?: number; height?: number }[] = JSON.parse(
  readFileSync(resolve(root, 'scripts/placeholders/manifest.json'), 'utf8')
);

// Mirrors placeholderProjects(): pid = `${discipline}-proyecto-${n}`, gallery g = 1..3.
const expected: Record<string, [number, number]> = {};
for (const d of disciplineDefs) {
  expected[`cards/${d.slug}.webp`] = [900, 1200];
  expected[`models/${d.slug}.webp`] = [1600, 1000]; // model poster, one per discipline
  for (let n = 1; n <= PROJECTS_PER_DISCIPLINE; n++) {
    const pid = `${d.slug}-proyecto-${n}`;
    expected[`projects/${pid}.webp`] = [1600, 1000];
    for (let g = 1; g <= 3; g++) expected[`gallery/${pid}-${g}.webp`] = [1600, 1000];
  }
}
expected['about/reel.webp'] = [1920, 1080];
expected['ambient/motion.webp'] = [1920, 1080];
expected['ambient/vj.webp'] = [1920, 1080];
expected['ambient/ilustracion.webp'] = [1920, 1080];
expected['ambient/desarrollo.webp'] = [1920, 1080];
expected['og/og.png'] = [1200, 630];

describe('placeholders', () => {
  it('manifest lists every expected key', () => {
    const files = manifest.map(m => m.file);
    for (const k of Object.keys(expected)) expect(files, k).toContain(k);
    expect(files).toContain('about/reel.mp4');
    expect(files).toContain('brand/favicon.svg');
  });

  it('ships no glb files', () => {
    expect(manifest.filter(m => m.file.endsWith('.glb'))).toEqual([]);
  });

  it('every file exists', () => {
    for (const m of manifest) expect(existsSync(resolve(pub, m.file)), m.file).toBe(true);
  });

  it('images have stated dimensions', async () => {
    for (const [k, [w, h]] of Object.entries(expected)) {
      const meta = await sharp(resolve(pub, k)).metadata();
      expect([meta.width, meta.height], k).toEqual([w, h]);
    }
  });
});
