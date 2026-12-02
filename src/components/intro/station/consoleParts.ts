import type { Quality } from '../../../lib/shared';
import type { ConsoleSpec } from './layout';

/**
 * Relief of a console, after the retro desks in docs/reference/intro-moodboard: a warm grey shell, a raked dark
 * deck with keys, fader slots and knobs, and a meter bridge at the back with knobs and a row of LEDs. Pure layout:
 * every part is an offset in the console's own frame (x across, y up, +z toward the chair, top of the shell at
 * y = 0) plus a tilt about x. createIntro bakes each part type into one InstancedMesh.
 */

export type Part = { o: [number, number, number]; s: [number, number, number]; rotX: number; color: number };
export type ConsoleParts = { body: Part[]; keys: Part[]; faders: Part[]; knobs: Part[]; leds: Part[] };

/** Brand amaranth (--stv-amaranth in src/styles/global.css). */
export const AMARANTH = 0x9c0d38;
const SHELL = 0x8f897c;
const DECK = 0x1e1c22;
const LEGS = 0x3a3a40;
const SLOT = 0x0d0c10;
const KEY = 0xe8dcc0;
const KEY_DARK = 0x55525c;
const KNOB = 0x2a2830;
const CAP = 0xb8b2a4;
const LED_GREEN = 0x7dffa0;
const LED_BLUE = 0x449dd1;

/** Upper bounds per console. Low keeps a moderate count; reduced keeps only a row of keys and a few knobs. */
type Detail = { keyRows: number; faders: number; deckKnobs: number; bridgeKnobs: number; leds: number };
export const DETAIL: Record<Quality, Detail> = {
  high: { keyRows: 3, faders: 12, deckKnobs: 12, bridgeKnobs: 16, leds: 24 },
  low: { keyRows: 2, faders: 6, deckKnobs: 6, bridgeKnobs: 6, leds: 8 },
  reduced: { keyRows: 1, faders: 0, deckKnobs: 4, bridgeKnobs: 0, leds: 0 },
};

/** Raked deck: a thick slab tilted toward the chair, sunk into the shell so only its wedge shows. */
const DECK_C: [number, number, number] = [0, 0.02, 0.2];
const DECK_TILT = 0.3;
const DECK_THICK = 0.4;
const DECK_LEN = 1.0;
/** Meter bridge: an upright panel at the back, leaning away from the chair. */
const BRIDGE_C: [number, number, number] = [0, 0.4, -0.55];
const BRIDGE_TILT = -0.35;
const BRIDGE_H = 0.8;
const BRIDGE_T = 0.1;

/** A point given in a tilted panel's own frame, as an offset in the console's frame (rotation about x, then c). */
function tilted(c: [number, number, number], tilt: number, x: number, y: number, z: number): [number, number, number] {
  const cs = Math.cos(tilt);
  const sn = Math.sin(tilt);
  return [c[0] + x, c[1] + y * cs - z * sn, c[2] + y * sn + z * cs];
}

/** `n` positions spread evenly over [a, b] (the middle when n = 1). */
const spread = (n: number, a: number, b: number) =>
  Array.from({ length: n }, (_, i) => (n === 1 ? (a + b) / 2 : a + ((b - a) * i) / (n - 1)));

export function consoleParts(c: ConsoleSpec, quality: Quality): ConsoleParts {
  const d = DETAIL[quality];
  const w = c.width;
  const parts: ConsoleParts = { body: [], keys: [], faders: [], knobs: [], leds: [] };
  /** Half of the usable width on the deck and the bridge. */
  const hs = (w - 0.1) / 2 - 0.15;
  const onDeck = (u: number, v: number, sy: number) => tilted(DECK_C, DECK_TILT, u, DECK_THICK / 2 + sy / 2, v);
  const onBridge = (u: number, h: number, sz: number) => tilted(BRIDGE_C, BRIDGE_TILT, u, h, BRIDGE_T / 2 + sz / 2);

  // Shell, legs, deck and bridge
  parts.body.push({ o: [0, -0.25, 0], s: [w, 0.5, 1.6], rotX: 0, color: SHELL });
  for (const side of [-1, 1]) parts.body.push({ o: [side * (w / 2 - 0.2), -0.9, 0.5], s: [0.15, 1.0, 0.15], rotX: 0, color: LEGS });
  parts.body.push({ o: DECK_C, s: [w - 0.1, DECK_THICK, DECK_LEN], rotX: DECK_TILT, color: DECK });
  parts.body.push({ o: BRIDGE_C, s: [w - 0.1, BRIDGE_H, BRIDGE_T], rotX: BRIDGE_TILT, color: SHELL });

  // Keys: the front band of the deck, rows from the front edge back.
  const cols = Math.max(1, Math.floor((2 * hs) / 0.18));
  const keyUs = spread(cols, -((cols - 1) * 0.18) / 2, ((cols - 1) * 0.18) / 2);
  for (let r = 0; r < d.keyRows; r++) {
    keyUs.forEach((u, k) => {
      const accent = (k + r * 3 + c.keys) % 11 === 0;
      const color = accent ? AMARANTH : r === 0 && k % 5 === 4 ? KEY_DARK : KEY;
      parts.keys.push({ o: onDeck(u, 0.42 - r * 0.14, 0.06), s: [0.15, 0.06, 0.11], rotX: DECK_TILT, color });
    });
  }

  // Faders: slots and caps on the left of the middle band.
  const faderEnd = -hs + 2 * hs * 0.55;
  const faders = Math.min(c.faders, d.faders, Math.floor((faderEnd + hs) / 0.16));
  spread(faders, -hs + 0.05, faderEnd - 0.05).forEach((u, k) => {
    parts.body.push({ o: onDeck(u, -0.25, 0.012), s: [0.03, 0.012, 0.36], rotX: DECK_TILT, color: SLOT });
    const v = -0.4 + (((k * 37 + c.faders * 13) % 10) / 10) * 0.3;
    parts.faders.push({ o: onDeck(u, v, 0.06), s: [0.1, 0.06, 0.06], rotX: DECK_TILT, color: k % 3 === 0 ? AMARANTH : CAP });
  });

  // Knobs: two rows on the right of the middle band (axis along the deck normal) ...
  const deckKnobs = Math.min(c.knobs, d.deckKnobs);
  const perRow = Math.ceil(deckKnobs / 2);
  for (let k = 0; k < deckKnobs; k++) {
    const row = Math.floor(k / perRow);
    const inRow = Math.min(perRow, deckKnobs - row * perRow);
    const u = spread(inRow, -hs + 2 * hs * 0.62, hs - 0.05)[k - row * perRow];
    parts.knobs.push({ o: onDeck(u, -0.15 - row * 0.2, 0.06), s: [0.1, 0.06, 0.1], rotX: DECK_TILT, color: k % 4 === 0 ? AMARANTH : CAP });
  }
  // ... and one row on the bridge (axis along the bridge normal), under a row of LEDs.
  const bridgeKnobs = Math.min(d.bridgeKnobs, Math.floor((2 * hs) / 0.16));
  spread(bridgeKnobs, -hs, hs).forEach((u, k) => {
    parts.knobs.push({ o: onBridge(u, 0.05, 0.06), s: [0.1, 0.06, 0.1], rotX: BRIDGE_TILT + Math.PI / 2, color: k % 5 === 2 ? AMARANTH : KNOB });
  });
  const leds = Math.min(d.leds, Math.floor((2 * hs) / 0.1));
  spread(leds, -hs, hs).forEach((u, k) => {
    const color = k % 7 === 3 ? LED_BLUE : k % 4 === 1 ? LED_GREEN : AMARANTH;
    parts.leds.push({ o: onBridge(u, 0.28, 0.02), s: [0.05, 0.03, 0.02], rotX: BRIDGE_TILT, color });
  });

  return parts;
}
