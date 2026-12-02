/** Rolling-window FPS average over frame timestamps (ms). Pure; no DOM. */
export function createFpsMeter(windowMs = 1500) {
  const stamps: number[] = [];
  return {
    tick(now: number): number {
      stamps.push(now);
      while (stamps.length > 2 && now - stamps[0] > windowMs) stamps.shift();
      return this.fps();
    },
    fps(): number {
      if (stamps.length < 2) return 0;
      const span = stamps[stamps.length - 1] - stamps[0];
      return span > 0 ? ((stamps.length - 1) * 1000) / span : 0;
    },
  };
}
