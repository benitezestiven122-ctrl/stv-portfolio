import { useEffect, useState, type RefObject } from 'react';

/** True while the referenced element intersects the viewport (plus margin). */
export function useActive(ref: RefObject<Element | null>, margin: string = '0px'): boolean {
  const [active, setActive] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setActive(e.isIntersecting), { rootMargin: margin });
    io.observe(el);
    return () => io.disconnect();
  }, [ref, margin]);

  return active;
}
