import { toItems } from '@/components/disciplines/items';
import type { Project } from '@/lib/types';

function project(n: number, cover: Project['cover']): Project {
  return { slug: `p-${n}`, title: `Title ${n}`, legend: `Legend ${n}`, cover } as Project;
}

describe('toItems', () => {
  it('maps slug/title/legend/href and keeps an image cover', () => {
    const [it0] = toItems([project(1, { kind: 'image', src: 'https://cdn.sanity.io/x.webp', alt: 'x' })], 'es', 'motion');
    expect(it0).toEqual({
      slug: 'p-1',
      title: 'Title 1',
      legend: 'Legend 1',
      href: '/es/motion/p-1/',
      image: 'https://cdn.sanity.io/x.webp',
      fallback: '/placeholders/projects/motion-p-1.webp',
    });
  });

  it('uses the video poster, else the placeholder', () => {
    const items = toItems(
      [
        project(1, { kind: 'video', src: '/v.mp4', poster: '/poster.webp' }),
        project(2, { kind: 'image', src: '', alt: '' }),
        project(3, { kind: 'model', src: '/m.glb' }),
        project(4, undefined as unknown as Project['cover']),
      ],
      'en',
      'vj',
    );
    expect(items.map((i) => i.image)).toEqual([
      '/poster.webp',
      '/placeholders/projects/vj-p-2.webp',
      '/placeholders/projects/vj-p-3.webp',
      '/placeholders/projects/vj-p-4.webp',
    ]);
    expect(items[0].href).toBe('/en/vj/p-1/');
  });

  it('handles 0, 1, 4 and 12 projects', () => {
    for (const n of [0, 1, 4, 12]) {
      const ps = Array.from({ length: n }, (_, i) => project(i + 1, { kind: 'image', src: `/i${i}.webp`, alt: '' }));
      const items = toItems(ps, 'es', 'motion');
      expect(items).toHaveLength(n);
      expect(new Set(items.map((i) => i.href)).size).toBe(n);
    }
  });
});
