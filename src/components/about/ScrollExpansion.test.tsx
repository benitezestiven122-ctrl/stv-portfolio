import React from 'react';
import { renderToString } from 'react-dom/server';
import ScrollExpansion from './ScrollExpansion';

describe('ScrollExpansion youtube', () => {
  it('shows the poster and no iframe before expanding (no YouTube network)', () => {
    const html = renderToString(
      <ScrollExpansion
        media={{ kind: 'youtube', id: 'abc123', poster: '/placeholders/about/reel.webp' }}
        title="T"
        body="B"
      />
    );
    expect(html).toContain('/placeholders/about/reel.webp');
    expect(html).not.toContain('<iframe');
    expect(html).not.toContain('youtube');
  });
});
