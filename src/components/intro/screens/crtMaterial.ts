import { ShaderMaterial, Vector2, Vector4 } from 'three';
import type { Texture } from 'three';
import { CHANNELS_GLSL } from './channels.glsl';
import { AQUARIUM_GLSL } from './aquarium.glsl';

/** Channel ids shared with the shader. The aquarium (span) has its own id. */
export const CHANNEL_ID = { static: 0, abstract: 1, ascii: 2, vector: 3, span: 4 } as const;

const VERTEX = /* glsl */ `
  attribute float aChannel;
  attribute float aSeed;
  attribute vec3 aKw;         // keyword glitch: word index (-1 none), start time, end time
  varying vec2 vUv;
  varying vec3 vKw;
  varying float vAspect;
  varying vec3 vWorld;
  varying float vChannel;
  varying float vSeed;
  void main() {
    vUv = uv;
    vChannel = aChannel;
    vSeed = aSeed;
    vKw = aKw;
    // Screen aspect (width / height) from the instance scale; rotations preserve lengths.
    vAspect = length(instanceMatrix[0].xyz) / max(length(instanceMatrix[1].xyz), 0.0001);
    vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0);
    vWorld = w.xyz;
    gl_Position = projectionMatrix * viewMatrix * w;
  }
`;

const FRAGMENT = (kwCount: number) => /* glsl */ `
  uniform float uTime;
  uniform float uChannel;     // negative: use the per-instance channel
  uniform vec4 uSpanRect;     // minU, minV, maxU, maxV of the span plane
  uniform vec2 uSpanAxis;     // lateral axis (x, z) of the span plane
  uniform float uSpanUv;      // 1 when the screen samples the span rectangle
  uniform sampler2D uKwTex;   // keyword atlas, one word per row
  uniform vec4 uKwRects[${kwCount}]; // text rect (u0, v0, u1, v1) per word
  varying vec3 vKw;
  varying float vAspect;
  varying vec2 vUv;
  varying vec3 vWorld;
  varying float vChannel;
  varying float vSeed;

  ${CHANNELS_GLSL}
  ${AQUARIUM_GLSL}

  vec2 barrel(vec2 uv) {
    vec2 c = uv * 2.0 - 1.0;
    c *= 1.0 + 0.1 * dot(c, c);
    return c * 0.5 + 0.5;
  }

  vec3 channel(float id, vec2 uv, float t) {
    if (id < 0.5) return chStatic(uv, t);
    if (id < 1.5) return chAbstract(uv, t);
    if (id < 2.5) return chAscii(uv, t);
    if (id < 3.5) return chVector(uv, t);
    return chAquarium(uv, t);
  }

  // #78c0e0 in linear space: the screens render into a linear target and OutputPass encodes sRGB, so this
  // lands on #78c0e0. The keyword layer is drawn after the vignette and flicker (not dimmed by them).
  const vec3 C_KW = vec3(0.188, 0.527, 0.745);

  // Keyword: Sarpanch text in sky blue over a dark tube, with scanlines.
  vec3 kwText(vec2 uv) {
    vec4 r = uKwRects[int(vKw.x + 0.5)];
    float ta = max((r.z - r.x) * 8.0, 0.5);   // text aspect: atlas cells are 8:1
    float tw = 0.84;
    float th = tw * vAspect / ta;
    if (th > 0.5) { th = 0.5; tw = th * ta / vAspect; }
    vec2 l = vec2((uv.x - 0.5) / tw + 0.5, (uv.y - 0.5) / th + 0.5);
    float m = 0.0;
    if (l.x > 0.0 && l.x < 1.0 && l.y > 0.0 && l.y < 1.0) m = texture2D(uKwTex, mix(r.xy, r.zw, l)).r;
    float sl = 0.7 + 0.3 * sin(uv.y * 260.0);
    m = clamp(m * 2.0, 0.0, 1.0);   // the atlas is minified a lot: saturate thin strokes
    return mix(C_PERSIAN * 0.5, C_KW, m) * mix(1.0, sl, m);
  }

  void main() {
    float id = uChannel >= 0.0 ? uChannel : vChannel;
    vec2 uv = vUv;
    if (uSpanUv > 0.5 && id > 3.5) {
      float u = dot(vWorld.xz, uSpanAxis);
      uv = vec2((u - uSpanRect.x) / (uSpanRect.z - uSpanRect.x), (vWorld.y - uSpanRect.y) / (uSpanRect.w - uSpanRect.y));
    }
    vec2 cuv = barrel(uv);
    if (cuv.x < 0.0 || cuv.x > 1.0 || cuv.y < 0.0 || cuv.y > 1.0) { gl_FragColor = vec4(0.02, 0.01, 0.03, 1.0); return; }
    // Keyword window: tears the picture sideways and fills it with static for 150 ms on entry and exit.
    float kwOn = 0.0;
    float edge = 0.0;
    if (vKw.x >= 0.0 && uTime >= vKw.y && uTime < vKw.z) {
      kwOn = 1.0;
      edge = 1.0 - min(clamp((uTime - vKw.y) / 0.15, 0.0, 1.0), clamp((vKw.z - uTime) / 0.15, 0.0, 1.0));
      cuv.x += edge * (h11(floor(cuv.y * 22.0) + floor(uTime * 40.0)) - 0.5) * 0.4;
    }
    float t = uTime + vSeed * 40.0;
    float ab = 0.0025;
    vec3 col;
    col.r = channel(id, cuv + vec2(ab, 0.0), t).r;
    col.g = channel(id, cuv, t).g;
    col.b = channel(id, cuv - vec2(ab, 0.0), t).b;
    // Wrapped time for the scanline roll and flicker: both phases repeat every 2π, so no seam.
    float tw = mod(uTime, 6.2831853);
    col *= 0.82 + 0.18 * sin(cuv.y * 420.0 + tw * 6.0);
    vec2 v = cuv - 0.5;
    col *= 1.0 - smoothstep(0.25, 0.85, length(v * vec2(1.0, 1.15)));
    col *= 0.95 + 0.05 * sin(tw * 50.0 + vSeed * 10.0);
    col *= 1.25;
    if (kwOn > 0.5) {
      float snow = h21(floor(cuv * vec2(120.0, 90.0)) + floor(uTime * 60.0));
      vec3 stat = mix(C_BELL, C_SKY * 1.6, snow) * 1.25;
      col = mix(kwText(cuv), mix(col, stat, 0.85), edge);
    }
    gl_FragColor = vec4(col, 1.0);
  }
`;

export type CrtMaterial = ShaderMaterial;

export type KeywordAtlasUniforms = { texture: Texture | null; rects: [number, number, number, number][] };

/** `kw` is absent when keywords are off (reduced motion): the aKw attribute then stays at -1. */
export function createCrtMaterial(kw?: KeywordAtlasUniforms): CrtMaterial {
  const rects = kw && kw.rects.length ? kw.rects : [[0, 0, 1, 1] as [number, number, number, number]];
  return new ShaderMaterial({
    uniforms: {
      uKwTex: { value: kw?.texture ?? null },
      uKwRects: { value: rects.map((r) => new Vector4(r[0], r[1], r[2], r[3])) },
      uTime: { value: 0 },
      uChannel: { value: -1 },
      uSpanRect: { value: new Vector4(-7, 0, 7, 9) },
      uSpanAxis: { value: new Vector2(1, 0) },
      uSpanUv: { value: 0 },
    },
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT(rects.length),
  });
}
