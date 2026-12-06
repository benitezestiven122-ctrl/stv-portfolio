// Deterministic retrofuturistic placeholder generator (sharp only, no network, no Math.random).
// Output: public/placeholders/** + scripts/placeholders/manifest.json
import sharp from 'sharp';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const OUT = resolve(here, '../../public/placeholders');

// Keep in sync with src/data/disciplines.ts + projects.ts (tests/unit/placeholders.test.ts guards drift).
export const DISCIPLINES = ['motion', 'vj', 'ilustracion', 'desarrollo'];
export const PROJECTS_PER_DISCIPLINE = 6;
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
// Ambient backgrounds per discipline (spec 5.5): retrofuturistic props, darkened 40 %.
// Add one entry per discipline component (motion: monitor racks + cables; vj: wall of screens).
function motionAmbientSvg(w, h, rand) {
  const parts = [];
  const rackW = 230, gap = 70, top = 120, bottom = h - 60;
  for (let x = 40; x < w; x += rackW + gap) {
    parts.push(`<rect x="${x}" y="${top}" width="${rackW}" height="${bottom - top}" fill="#0b050d" stroke="#2a1a30" stroke-width="4"/>`);
    for (let y = top + 20; y + 110 < bottom; y += 130) {
      const lit = rand() > 0.35;
      const c = ACCENTS[Math.floor(rand() * ACCENTS.length)];
      parts.push(`<rect x="${x + 18}" y="${y}" width="${rackW - 36}" height="100" rx="14" fill="${lit ? c : '#120a16'}" fill-opacity="${lit ? 0.35 : 1}" stroke="${FG}" stroke-opacity="0.45" stroke-width="3"/>`);
      if (lit) for (let k = 0; k < 4; k++) {
        parts.push(`<rect x="${x + 32}" y="${y + 16 + k * 20}" width="${Math.round((rackW - 64) * (0.3 + rand() * 0.7))}" height="6" fill="${FG}" fill-opacity="0.6"/>`);
      }
      parts.push(`<circle cx="${x + rackW - 30}" cy="${y + 112}" r="4" fill="${rand() > 0.5 ? '#9c0d38' : FG}"/>`);
    }
  }
  for (let i = 0; i < 9; i++) {
    const x1 = Math.round(rand() * w), x2 = Math.round(rand() * w), sag = Math.round(h * (0.15 + rand() * 0.25));
    parts.push(`<path d="M${x1} 0 C ${x1} ${sag}, ${x2} ${sag}, ${x2} ${top}" fill="none" stroke="${i % 3 ? '#2a1a30' : '#192bc2'}" stroke-width="${6 + Math.round(rand() * 8)}" stroke-linecap="round"/>`);
  }
  for (let i = 0; i < 7; i++) {
    const x1 = Math.round(rand() * w), x2 = Math.round(rand() * w);
    parts.push(`<path d="M${x1} ${bottom} Q ${(x1 + x2) / 2} ${h + 40}, ${x2} ${bottom}" fill="none" stroke="#2a1a30" stroke-width="10"/>`);
  }
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">
<defs><radialGradient id="v" cx="50%" cy="50%" r="70%"><stop offset="0.3" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="0.8"/></radialGradient>
<pattern id="s" width="4" height="4" patternUnits="userSpaceOnUse"><rect width="4" height="2" fill="#000" fill-opacity="0.35"/></pattern></defs>
<rect width="${w}" height="${h}" fill="${BG}"/>${parts.join('')}
<rect width="${w}" height="${h}" fill="url(#s)"/><rect width="${w}" height="${h}" fill="url(#v)"/></svg>`);
}
// vj: wall of CRT screens (bezels, scanlines, a few lit) on a floor of cables.
function vjAmbientSvg(w, h, rand) {
  const parts = [];
  const cols = 9, rows = 5, pad = 26, left = 60, top = 70;
  const cw = (w - left * 2 - pad * (cols - 1)) / cols, ch = (h - 220 - pad * (rows - 1)) / rows;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = Math.round(left + c * (cw + pad)), y = Math.round(top + r * (ch + pad));
      const lit = rand() > 0.4;
      const col = ACCENTS[Math.floor(rand() * ACCENTS.length)];
      parts.push(`<rect x="${x}" y="${y}" width="${Math.round(cw)}" height="${Math.round(ch)}" rx="12" fill="#0b050d" stroke="#2a1a30" stroke-width="6"/>`);
      parts.push(`<rect x="${x + 14}" y="${y + 12}" width="${Math.round(cw - 28)}" height="${Math.round(ch - 30)}" rx="18" fill="${lit ? col : '#120a16'}" fill-opacity="${lit ? 0.4 : 1}" stroke="${FG}" stroke-opacity="${lit ? 0.5 : 0.15}" stroke-width="2"/>`);
      if (lit) {
        const bars = 2 + Math.floor(rand() * 3);
        for (let k = 0; k < bars; k++) {
          parts.push(`<rect x="${x + 28}" y="${Math.round(y + 26 + k * ((ch - 60) / bars))}" width="${Math.round((cw - 56) * (0.3 + rand() * 0.7))}" height="5" fill="${FG}" fill-opacity="0.55"/>`);
        }
      }
      parts.push(`<circle cx="${Math.round(x + cw - 18)}" cy="${Math.round(y + ch - 9)}" r="3" fill="${lit ? FG : '#9c0d38'}"/>`);
    }
  }
  const floor = h - 120;
  for (let i = 0; i < 12; i++) {
    const x1 = Math.round(rand() * w), x2 = Math.round(rand() * w);
    parts.push(`<path d="M${x1} ${floor} Q ${(x1 + x2) / 2} ${h + 60}, ${x2} ${floor}" fill="none" stroke="${i % 4 ? '#2a1a30' : '#192bc2'}" stroke-width="${6 + Math.round(rand() * 8)}" stroke-linecap="round"/>`);
  }
  parts.push(`<rect x="0" y="${floor}" width="${w}" height="10" fill="#2a1a30"/>`);
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">
<defs><radialGradient id="v" cx="50%" cy="45%" r="70%"><stop offset="0.3" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="0.8"/></radialGradient>
<pattern id="s" width="4" height="4" patternUnits="userSpaceOnUse"><rect width="4" height="2" fill="#000" fill-opacity="0.35"/></pattern></defs>
<rect width="${w}" height="${h}" fill="${BG}"/>${parts.join('')}
<rect width="${w}" height="${h}" fill="url(#s)"/><rect width="${w}" height="${h}" fill="url(#v)"/></svg>`);
}
// ilustracion: light table with pinned sketch sheets (left) and a retro flatbed scanner (right).
function ilustracionAmbientSvg(w, h, rand) {
  const parts = [];
  // Desk.
  parts.push(`<rect x="0" y="${h - 260}" width="${w}" height="260" fill="#0b050d"/>`);
  parts.push(`<rect x="0" y="${h - 262}" width="${w}" height="6" fill="#2a1a30"/>`);
  // Light table: slanted glowing panel on legs.
  const tx = 120, ty = 170, tw = 980, th = 560;
  parts.push(`<rect x="${tx - 24}" y="${ty - 24}" width="${tw + 48}" height="${th + 48}" rx="18" fill="#120a16" stroke="#2a1a30" stroke-width="8"/>`);
  parts.push(`<rect x="${tx}" y="${ty}" width="${tw}" height="${th}" rx="8" fill="url(#lt)"/>`);
  for (let i = 0; i < 6; i++) {
    const sw = 220 + Math.round(rand() * 120), sh = Math.round(sw * 1.3);
    const sx = Math.round(tx + 30 + rand() * (tw - sw - 60)), sy = Math.round(ty + 20 + rand() * (th - sh - 30));
    const rot = Math.round((rand() - 0.5) * 16);
    parts.push(`<g transform="rotate(${rot} ${sx + sw / 2} ${sy + sh / 2})"><rect x="${sx}" y="${sy}" width="${sw}" height="${Math.min(sh, th - 40)}" fill="${FG}" fill-opacity="0.16" stroke="${FG}" stroke-opacity="0.5" stroke-width="2"/>`);
    for (let k = 0; k < 5; k++) {
      const y0 = sy + 30 + k * 40, x0 = sx + 20, x1 = sx + sw - 20;
      parts.push(`<path d="M${x0} ${y0} Q ${Math.round((x0 + x1) / 2)} ${Math.round(y0 - 30 + rand() * 60)}, ${x1} ${Math.round(y0 + rand() * 20)}" fill="none" stroke="#0b050d" stroke-opacity="0.55" stroke-width="3"/>`);
    }
    parts.push(`<circle cx="${sx + sw / 2}" cy="${sy + 8}" r="6" fill="#9c0d38"/></g>`);
  }
  parts.push(`<rect x="${tx + 60}" y="${ty + th + 24}" width="18" height="${h - 262 - ty - th - 24}" fill="#2a1a30"/>`);
  parts.push(`<rect x="${tx + tw - 78}" y="${ty + th + 24}" width="18" height="${h - 262 - ty - th - 24}" fill="#2a1a30"/>`);
  // Flatbed scanner: body, open lid, lit scan bar.
  const sx = 1260, sy = h - 420, sw = 560, sh = 150;
  parts.push(`<path d="M${sx + 20} ${sy} L${sx + 60} ${sy - 300} L${sx + sw - 20} ${sy - 300} L${sx + sw - 40} ${sy}" fill="#120a16" stroke="#2a1a30" stroke-width="6"/>`);
  parts.push(`<rect x="${sx}" y="${sy}" width="${sw}" height="${sh}" rx="14" fill="#120a16" stroke="#2a1a30" stroke-width="6"/>`);
  parts.push(`<rect x="${sx + 24}" y="${sy + 16}" width="${sw - 48}" height="36" rx="4" fill="#0b050d" stroke="${FG}" stroke-opacity="0.35" stroke-width="2"/>`);
  parts.push(`<rect x="${sx + 24 + Math.round(rand() * (sw - 80))}" y="${sy + 14}" width="14" height="40" fill="${FG}" fill-opacity="0.9"/>`);
  parts.push(`<rect x="${sx + 24}" y="${sy + 70}" width="140" height="16" rx="3" fill="#192bc2" fill-opacity="0.6"/>`);
  for (let k = 0; k < 3; k++) parts.push(`<circle cx="${sx + sw - 50 - k * 34}" cy="${sy + 100}" r="9" fill="${k ? '#2a1a30' : '#9c0d38'}"/>`);
  // Cables on the desk.
  for (let i = 0; i < 6; i++) {
    const x1 = Math.round(rand() * w), x2 = Math.round(rand() * w), y = h - 200 + Math.round(rand() * 120);
    parts.push(`<path d="M${x1} ${y} Q ${(x1 + x2) / 2} ${h + 20}, ${x2} ${y}" fill="none" stroke="${i % 3 ? '#2a1a30' : '#192bc2'}" stroke-width="${6 + Math.round(rand() * 6)}" stroke-linecap="round"/>`);
  }
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">
<defs><linearGradient id="lt" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${FG}" stop-opacity="0.55"/><stop offset="1" stop-color="#449dd1" stop-opacity="0.3"/></linearGradient>
<radialGradient id="v" cx="40%" cy="40%" r="75%"><stop offset="0.3" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="0.8"/></radialGradient>
<pattern id="s" width="4" height="4" patternUnits="userSpaceOnUse"><rect width="4" height="2" fill="#000" fill-opacity="0.35"/></pattern></defs>
<rect width="${w}" height="${h}" fill="${BG}"/>${parts.join('')}
<rect width="${w}" height="${h}" fill="url(#s)"/><rect width="${w}" height="${h}" fill="url(#v)"/></svg>`);
}
// desarrollo: retro CRT terminals with lines of code on desks, server towers behind.
function desarrolloAmbientSvg(w, h, rand) {
  const parts = [];
  const floor = h - 150;
  for (let x = 30; x < w; x += 170) {
    const th = Math.round(h * (0.45 + rand() * 0.25)), tw = 130;
    parts.push(`<rect x="${x}" y="${floor - th}" width="${tw}" height="${th}" fill="#0b050d" stroke="#2a1a30" stroke-width="4"/>`);
    for (let y = floor - th + 18; y + 14 < floor; y += 26) {
      parts.push(`<rect x="${x + 14}" y="${y}" width="${tw - 28}" height="14" fill="#120a16" stroke="#2a1a30" stroke-width="2"/>`);
      if (rand() > 0.55) parts.push(`<circle cx="${x + tw - 24}" cy="${y + 7}" r="3" fill="${rand() > 0.3 ? FG : '#9c0d38'}"/>`);
    }
  }
  parts.push(`<rect x="0" y="${floor}" width="${w}" height="${h - floor}" fill="#120a16"/>`);
  for (let i = 0; i < 4; i++) {
    const tw = 340, x = Math.round(90 + i * ((w - 180 - tw) / 3)), y = floor - 300 + Math.round(rand() * 40);
    parts.push(`<rect x="${x}" y="${y}" width="${tw}" height="260" rx="26" fill="#2a1a30" stroke="#0b050d" stroke-width="6"/>`);
    parts.push(`<rect x="${x + 28}" y="${y + 26}" width="${tw - 56}" height="190" rx="18" fill="#0b050d"/>`);
    for (let k = 0; k < 8; k++) {
      const indent = (k % 3) * 18;
      parts.push(`<rect x="${x + 46 + indent}" y="${y + 44 + k * 21}" width="${Math.round((tw - 120 - indent) * (0.25 + rand() * 0.75))}" height="8" fill="${k === 0 ? '#449dd1' : FG}" fill-opacity="${0.35 + rand() * 0.4}"/>`);
    }
    parts.push(`<rect x="${x + tw / 2 - 60}" y="${y + 260}" width="120" height="${floor - y - 260 + 8}" fill="#2a1a30"/>`);
    parts.push(`<rect x="${x - 10}" y="${floor + 14}" width="${tw + 20}" height="40" rx="8" fill="#2a1a30" stroke="#0b050d" stroke-width="4"/>`);
  }
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">
<defs><radialGradient id="v" cx="50%" cy="45%" r="75%"><stop offset="0.3" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="0.8"/></radialGradient>
<pattern id="s" width="4" height="4" patternUnits="userSpaceOnUse"><rect width="4" height="2" fill="#000" fill-opacity="0.35"/></pattern></defs>
<rect width="${w}" height="${h}" fill="${BG}"/>${parts.join('')}
<rect width="${w}" height="${h}" fill="url(#s)"/><rect width="${w}" height="${h}" fill="url(#v)"/></svg>`);
}
const AMBIENT = { motion: motionAmbientSvg, vj: vjAmbientSvg, ilustracion: ilustracionAmbientSvg, desarrollo: desarrolloAmbientSvg };
for (const [slug, svg] of Object.entries(AMBIENT)) {
  const file = `ambient/${slug}.webp`;
  const path = resolve(OUT, file);
  mkdirSync(dirname(path), { recursive: true });
  await sharp(svg(1920, 1080, rng(file))).modulate({ brightness: 0.6 }).webp({ quality: 50, effort: 4 }).toFile(path);
  manifest.push({ file, width: 1920, height: 1080 });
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
