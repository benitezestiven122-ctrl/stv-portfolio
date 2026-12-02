// Deterministic retrofuturistic placeholder generator (sharp only, no network, no Math.random).
// Output: public/placeholders/** + scripts/placeholders/manifest.json
import sharp from 'sharp';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const OUT = resolve(here, '../../public/placeholders');

// Keep in sync with src/data/disciplines.ts + projects.ts (tests/unit/placeholders.test.ts guards drift).
export const DISCIPLINES = ['3d', 'ilustracion', 'motion', 'vj', 'diseno-web', 'desarrollo-web'];
export const PROJECTS_PER_DISCIPLINE = 4;
export const GALLERY_PER_PROJECT = 3;

const BG = '#160a1a';
const FG = '#78c0e0';
const ACCENTS = ['#449dd1', '#192bc2', '#9c0d38'];

function hash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
export function rng(seedStr) {
  let a = hash(seedStr);
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const RAMP = ' .:-=+*#%@';

function asciiGrid(w, h, rand, cell) {
  const cols = Math.floor(w / (cell * 0.6));
  const rows = Math.floor(h / cell);
  const p = Array.from({ length: 4 }, () => [rand() * 6 + 1, rand() * 6 + 1, rand() * Math.PI * 2]);
  const lines = [];
  for (let y = 0; y < rows; y++) {
    let s = '';
    for (let x = 0; x < cols; x++) {
      const u = x / cols, v = y / rows;
      let d = 0;
      for (const [fx, fy, ph] of p) d += Math.sin(u * fx * 3 + v * fy * 2 + ph);
      d = d / 8 + 0.5;
      const r = Math.hypot(u - 0.5, (v - 0.5) * 1.2);
      d *= Math.max(0, 1.15 - r * 1.6);
      s += RAMP[Math.max(0, Math.min(RAMP.length - 1, Math.floor(d * RAMP.length)))];
    }
    lines.push(s);
  }
  return lines;
}

function esc(s) { return s.replace(/&/g, '&amp;').replace(/</g, '&lt;'); }

function overlaySvg(w, h, label, key, rand) {
  const cell = Math.round(Math.max(w, h) / 90);
  const lines = asciiGrid(w, h, rand, cell);
  const accent = ACCENTS[Math.floor(rand() * ACCENTS.length)];
  const accent2 = ACCENTS[(ACCENTS.indexOf(accent) + 1) % ACCENTS.length];
  const fs = Math.round(cell * 0.95);
  const ascii = lines
    .map((l, i) => `<text x="${cell}" y="${(i + 1) * cell}" xml:space="preserve">${esc(l)}</text>`)
    .join('');
  const big = Math.round(Math.min(w * 0.11, h * 0.09));
  const small = Math.round(big * 0.38);
  const pad = Math.round(w * 0.05);
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">
<defs>
<radialGradient id="glow" cx="50%" cy="50%" r="65%"><stop offset="0" stop-color="${accent}" stop-opacity="0.38"/><stop offset="0.6" stop-color="${accent2}" stop-opacity="0.10"/><stop offset="1" stop-color="${BG}" stop-opacity="0"/></radialGradient>
<radialGradient id="vig" cx="50%" cy="50%" r="75%"><stop offset="0.45" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="0.85"/></radialGradient>
<pattern id="scan" width="4" height="4" patternUnits="userSpaceOnUse"><rect width="4" height="2" fill="#000" fill-opacity="0.35"/></pattern>
</defs>
<rect width="${w}" height="${h}" fill="url(#glow)"/>
<g font-family="Consolas, 'Courier New', monospace" font-size="${fs}" fill="${FG}" fill-opacity="0.55">${ascii}</g>
<rect x="${pad / 2}" y="${pad / 2}" width="${w - pad}" height="${h - pad}" rx="${Math.round(w * 0.02)}" fill="none" stroke="${FG}" stroke-opacity="0.5" stroke-width="3"/>
<g font-family="Consolas, 'Courier New', monospace" fill="${FG}">
<text x="${pad}" y="${h - pad - small * 1.6}" font-size="${big}" font-weight="bold">${esc(label)}</text>
<text x="${pad}" y="${h - pad}" font-size="${small}" fill-opacity="0.8">&gt; ${esc(key)}_</text>
</g>
<rect width="${w}" height="${h}" fill="url(#scan)"/>
<rect width="${w}" height="${h}" fill="url(#vig)"/>
</svg>`);
}

function noiseBuffer(w, h, rand, amp) {
  const buf = Buffer.alloc(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    const v = Math.floor(rand() * 255);
    buf[i * 4] = v; buf[i * 4 + 1] = v; buf[i * 4 + 2] = v;
    buf[i * 4 + 3] = Math.floor(amp * 255);
  }
  return buf;
}

async function render(key, w, h, label) {
  const rand = rng(key);
  // noise at half res, upscaled: chunkier static, smaller files
  const nw = Math.ceil(w / 2), nh = Math.ceil(h / 2);
  const noise = await sharp(noiseBuffer(nw, nh, rand, 0.12), { raw: { width: nw, height: nh, channels: 4 } })
    .resize(w, h, { kernel: 'nearest' }).png().toBuffer();
  return sharp({ create: { width: w, height: h, channels: 3, background: BG } })
    .composite([
      { input: overlaySvg(w, h, label, key, rand), top: 0, left: 0 },
      { input: noise, top: 0, left: 0, blend: 'over' }
    ]);
}

const manifest = [];
async function emit(file, w, h, label, fmt = 'webp') {
  const path = resolve(OUT, file);
  mkdirSync(dirname(path), { recursive: true });
  const img = await render(file.replace(/\.\w+$/, ''), w, h, label);
  if (fmt === 'png') await img.png({ compressionLevel: 9, palette: true, quality: 70 }).toFile(path);
  else await img.webp({ quality: 50, effort: 4 }).toFile(path);
  manifest.push({ file, width: w, height: h });
}

for (const d of DISCIPLINES) {
  await emit(`cards/${d}.webp`, 900, 1200, d.toUpperCase());
  // Model poster, shown while the model src is '' (key = discipline slug, see content.ts).
  await emit(`models/${d}.webp`, 1600, 1000, `${d.toUpperCase()} // MODEL`);
  for (let n = 1; n <= PROJECTS_PER_DISCIPLINE; n++) {
    const pid = `${d}-proyecto-${n}`;
    await emit(`projects/${pid}.webp`, 1600, 1000, `${d.toUpperCase()} // 0${n}`);
    for (let g = 1; g <= GALLERY_PER_PROJECT; g++) {
      await emit(`gallery/${pid}-${g}.webp`, 1600, 1000, `${d.toUpperCase()} // 0${n}.${g}`);
    }
  }
}
await emit('about/reel.webp', 1920, 1080, 'REEL');
await emit('og/og.png', 1200, 630, 'STV MOTIONS', 'png');

// favicon: hand-written SVG
mkdirSync(resolve(OUT, 'brand'), { recursive: true });
writeFileSync(resolve(OUT, 'brand/favicon.svg'), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
<rect width="64" height="64" rx="10" fill="#160a1a"/>
<rect x="8" y="10" width="48" height="36" rx="6" fill="#0b050d" stroke="#78c0e0" stroke-width="3"/>
<path d="M18 20h28M18 27h28M18 34h28" stroke="#449dd1" stroke-width="2" opacity=".55"/>
<path d="M22 38l7-12 6 8 4-5 6 9z" fill="#78c0e0"/>
<rect x="24" y="48" width="16" height="5" fill="#9c0d38"/>
</svg>
`);
manifest.push({ file: 'brand/favicon.svg' });
manifest.push({ file: 'about/reel.mp4' }); // built by videos.mjs

writeFileSync(resolve(here, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
console.log(`placeholders: ${manifest.length} entries`);
