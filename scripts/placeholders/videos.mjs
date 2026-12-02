// Builds public/placeholders/about/reel.mp4 from 5 project covers (run fallback.mjs first).
import { spawnSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../../public/placeholders');
const covers = ['3d', 'ilustracion', 'motion', 'vj', 'diseno-web'].map(d => resolve(root, `projects/${d}-proyecto-1.webp`));
const out = resolve(root, 'about/reel.mp4');
mkdirSync(dirname(out), { recursive: true });

const SEG = 2, FPS = 12, FR = SEG * FPS;
const args = ['-y', '-v', 'error'];
for (const c of covers) args.push('-i', c);
const parts = covers.map((_, i) =>
  `[${i}:v]scale=3840:-1,gblur=sigma=5,zoompan=z='1+0.1*on/${FR}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${FR}:s=1920x1080:fps=${FPS},setsar=1[v${i}]`);
const cat = covers.map((_, i) => `[v${i}]`).join('') + `concat=n=${covers.length}:v=1:a=0[c]`;
const noiseSrc = `color=c=gray:s=96x54:r=${FPS}:d=10,noise=alls=20:allf=t,scale=1920:1080:flags=neighbor,format=yuv420p[n]`;
// static is incompressible: generate it at 1/10 res and blend, so the mp4 stays small
const fx = `[c]format=yuv420p[cc];[cc][n]blend=all_mode=overlay:all_opacity=0.10,drawgrid=w=iw:h=4:t=1:c=black@0.25,vignette=PI/4,format=yuv420p[o]`;
args.push('-filter_complex', [...parts, cat, noiseSrc, fx].join(';'), '-map', '[o]',
  '-t', '10', '-r', String(FPS), '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23', '-an',
  '-movflags', '+faststart', out);
const r = spawnSync('ffmpeg', args, { stdio: 'inherit' });
if (r.status !== 0) process.exit(r.status ?? 1);
console.log('reel.mp4 written');
