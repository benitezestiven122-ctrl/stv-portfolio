// Pure layout math for WorksWheel (adapted from 21st "WorksWheel"; unit-tested, no DOM).
//
// One number drives everything: `turn`. 0 = ring (cards round the label);
// 0..1 = the ring blows open into a vertical drum; 1 + i = item i at the front.
// So turn spans [0, count] and every count >= 1 has a valid front.

/* Geometry: the card is measured against the stage, everything else against the
   card, so a narrow stage scales the whole wheel down with it. */
export const CARD_H = 0.38; // front card height, of the stage
export const CARD_MAX_W = 0.34; // ... but never wider than this much of the stage
export const CARD_MAX_W_MOBILE = 0.62; // narrow stage: the card may use more width
export const CARD_RATIO = 1.45; // card width / height
export const STEP = 40; // degrees between cards on the drum
const DRUM = 2.22; // drum radius, in card heights
const LENS = 2.7; // perspective distance, in card heights
const RING_R = 1.14; // ring radius, in card heights
const BOW = 1.82; // radius of the side arc the drum curves round (centre off to the left)
const TITLE = 0.124; // ring label size, in card heights
const INDEX = 0.04; // index list size, in card heights
/** Items either side of the front still drawn on the drum (past this: edge-on / heaped). */
export const CULL = 1.6;
const MOBILE = 768;

export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const rad = (deg: number) => (deg * Math.PI) / 180;
/** Rounded for CSS (no `1e-7`, no `-0`). */
const css = (v: number) => {
  const r = Math.round(v * 1000) / 1000;
  return r === 0 ? 0 : r;
};

export interface WheelMetrics {
  cardW: number;
  cardH: number;
  ringR: number;
  ringScale: number;
  drumR: number;
  bow: number;
  depth: number;
  title: number;
  index: number;
}

export function wheelMetrics(w: number, h: number, count: number): WheelMetrics {
  const maxW = w < MOBILE ? CARD_MAX_W_MOBILE : CARD_MAX_W;
  const cardW = Math.max(0, Math.min(h * CARD_H * CARD_RATIO, w * maxW));
  const cardH = cardW / CARD_RATIO;
  const ringR = cardH * RING_R;
  // Shrink ring cards until the circle reads as a closed loop, however many items.
  const ringScale = count > 0 ? clamp((((2 * Math.PI * ringR) / count) * 0.82) / (cardW || 1), 0.16, 1) : 1;
  return {
    cardW,
    cardH,
    ringR,
    ringScale,
    drumR: cardH * DRUM,
    bow: cardH * BOW,
    depth: Math.max(1, cardH * LENS),
    title: cardH * TITLE,
    index: cardH * INDEX,
  };
}

/** Highest turn: the last item at the front (0 with no items). */
export const maxTurn = (count: number) => Math.max(0, count);

/** Turn that puts item `i` (clamped) at the front of the drum. */
export const turnForFront = (i: number, count: number) => 1 + clamp(Math.round(i), 0, Math.max(0, count - 1));

/** Item nearest the front at `turn` (0 while the ring is up). */
export const frontIndex = (turn: number, count: number) =>
  count > 0 ? clamp(Math.round(Math.max(0, turn - 1)), 0, count - 1) : 0;

/** Where a released gesture rests: on an item (or the ring), never between two. */
export const settleTurn = (turn: number, count: number) => clamp(Math.round(turn), 0, maxTurn(count));

/** Ring <-> drum mix: 0 = ring, 1 = drum. */
export const drumMix = (turn: number) => clamp(turn, 0, 1);

export interface CardPose {
  transform: string;
  /** Face scale (ring cards are smaller). */
  scale: number;
  opacity: 0 | 1;
  z: number;
}

/** Pose of card `i` at `turn`. Ring terms fade out as the drum terms fade in. */
export function cardPose(i: number, turn: number, count: number, m: WheelMetrics): CardPose {
  const mix = drumMix(turn);
  const pos = Math.max(0, turn - 1);
  const d = i - pos;
  const drumDeg = d * STEP;
  const ringDeg = d * (360 / Math.max(1, count));
  const bowX = -m.bow * (1 - Math.cos(rad(drumDeg)));
  const transform =
    `translateX(${css(mix * bowX)}px)` +
    ` rotateZ(${css((1 - mix) * ringDeg)}deg) translateY(${css(-(1 - mix) * m.ringR)}px)` +
    ` rotateX(${css(mix * drumDeg)}deg) translateZ(${css(mix * m.drumR)}px)`;
  return {
    transform,
    scale: lerp(m.ringScale, 1, mix),
    // Culled by distance, not angle: past the neighbours cards heap on the vanishing point.
    opacity: mix > 0.5 && Math.abs(d) > CULL ? 0 : 1,
    z: Math.round(100 - Math.abs(d) * 2),
  };
}
