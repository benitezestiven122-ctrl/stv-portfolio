import React, { useEffect, useRef, useState } from 'react';
import { motion, useMotionValueEvent, useReducedMotion, useScroll, useTransform } from 'motion/react';
import type { Media } from '../../lib/types';

type Props = { media: Media; title: string; body: string };

const EXPAND_END = 0.6; // scroll progress where media reaches full width
const TEXT_START = 0.65;

function posterOf(m: Media): string | undefined {
  if (m.kind === 'image') return m.src;
  if (m.kind === 'video' || m.kind === 'youtube') return m.poster;
  return undefined;
}

function MediaView({ media, expanded, reduced }: { media: Media; expanded: boolean; reduced: boolean }) {
  const cls = 'h-full w-full object-cover';
  if (media.kind === 'video') {
    if (reduced) {
      return <video className={cls} src={media.src} poster={media.poster} controls preload="none" muted playsInline />;
    }
    return <video className={cls} src={media.src} poster={media.poster} muted autoPlay loop playsInline />;
  }
  if (media.kind === 'youtube') {
    return expanded ? (
      <iframe
        className={cls}
        src={`https://www.youtube-nocookie.com/embed/${media.id}?rel=0`}
        title="Video"
        allow="autoplay; encrypted-media; picture-in-picture"
        allowFullScreen
      />
    ) : (
      <img className={cls} src={media.poster} alt="" />
    );
  }
  const src = posterOf(media);
  return src ? <img className={cls} src={src} alt={media.kind === 'image' ? media.alt : ''} /> : null;
}

export default function ScrollExpansion({ media, title, body }: Props) {
  const prefersReduced = useReducedMotion();
  // Render the animated tree until mounted so SSR and first client render match.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const reduced = mounted && !!prefersReduced;
  const ref = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start start', 'end end'] });
  const width = useTransform(scrollYProgress, [0, EXPAND_END], ['35vw', '100vw']);
  const height = useTransform(scrollYProgress, [0, EXPAND_END], ['40vh', '100vh']);
  const textOpacity = useTransform(scrollYProgress, [TEXT_START, 0.9], [0, 1]);
  const [expanded, setExpanded] = useState(false);
  useMotionValueEvent(scrollYProgress, 'change', (v) => setExpanded(v >= EXPAND_END));

  if (reduced) {
    return (
      <div ref={ref} className="relative w-full">
        <div data-about-media className="h-[60vh] w-full overflow-hidden">
          <MediaView media={media} expanded reduced />
        </div>
        <div data-about-text style={{ opacity: 1 }} className="mx-auto max-w-2xl px-6 py-12">
          <h2 className="mb-4 text-3xl font-bold">{title}</h2>
          <p>{body}</p>
        </div>
      </div>
    );
  }

  return (
    <div ref={ref} className="relative w-full" style={{ height: '250vh' }}>
      <div className="sticky top-0 flex h-screen w-full items-center justify-center overflow-hidden">
        <motion.div data-about-media className="relative overflow-hidden" style={{ width, height }}>
          <MediaView media={media} expanded={expanded} reduced={false} />
        </motion.div>
        <motion.div
          data-about-text
          style={{ opacity: textOpacity }}
          className="pointer-events-none absolute inset-x-0 bottom-24 mx-auto max-w-2xl px-6 text-center"
        >
          <h2 className="mb-4 text-3xl font-bold">{title}</h2>
          <p>{body}</p>
        </motion.div>
      </div>
    </div>
  );
}
