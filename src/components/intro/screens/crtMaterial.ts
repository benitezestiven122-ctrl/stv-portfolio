import { ShaderMaterial, Vector2, Vector4 } from 'three';
import { CHANNELS_GLSL } from './channels.glsl';
import { AQUARIUM_GLSL } from './aquarium.glsl';

/** Channel ids shared with the shader. The aquarium (span) has its own id. */
export const CHANNEL_ID = { static: 0, abstract: 1, ascii: 2, vector: 3, span: 4 } as const;

const VERTEX = /* glsl */ `
  attribute float aChannel;
  attribute float aSeed;
  varying vec2 vUv;
  varying vec3 vWorld;
  varying float vChannel;
  varying float vSeed;
  void main() {
    vUv = uv;
    vChannel = aChannel;
    vSeed = aSeed;
    vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0);
    vWorld = w.xyz;
    gl_Position = projectionMatrix * viewMatrix * w;
  }
`;

const FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform float uChannel;     // negative: use the per-instance channel
  uniform vec4 uSpanRect;     // minU, minV, maxU, maxV of the span plane
  uniform vec2 uSpanAxis;     // lateral axis (x, z) of the span plane
  uniform float uSpanUv;      // 1 when the screen samples the span rectangle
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

  void main() {
    float id = uChannel >= 0.0 ? uChannel : vChannel;
    vec2 uv = vUv;
    if (uSpanUv > 0.5 && id > 3.5) {
      float u = dot(vWorld.xz, uSpanAxis);
      uv = vec2((u - uSpanRect.x) / (uSpanRect.z - uSpanRect.x), (vWorld.y - uSpanRect.y) / (uSpanRect.w - uSpanRect.y));
    }
    vec2 cuv = barrel(uv);
    if (cuv.x < 0.0 || cuv.x > 1.0 || cuv.y < 0.0 || cuv.y > 1.0) { gl_FragColor = vec4(0.02, 0.01, 0.03, 1.0); return; }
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
    gl_FragColor = vec4(col * 1.25, 1.0);
  }
`;

export type CrtMaterial = ShaderMaterial;

export function createCrtMaterial(): CrtMaterial {
  return new ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uChannel: { value: -1 },
      uSpanRect: { value: new Vector4(-7, 0, 7, 9) },
      uSpanAxis: { value: new Vector2(1, 0) },
      uSpanUv: { value: 0 },
    },
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
  });
}
