import { BoxGeometry, Color, Matrix4, Mesh, ShaderMaterial, Vector3 } from 'three';
import type { GlyphField } from './sdfGlyph';

// The letter raymarcher is ported from docs/reference/heatwave.tsx (carve + LETTER shader). The spotlight
// uniforms are dropped, and a uLit uniform dims a letter that has not lit up yet. uBold thickens the strokes by
// offsetting the field, and rays that miss the solid paint a dark outline fading into an amaranth halo, so the
// word reads over the bright monitors on every tier (bloom only runs on high).

/** On/off pattern of a neon tube catching power, sampled by progress */
export const FLICKER = [1, 0, 1, 0.2, 1, 0, 1];

export type Palette = { top: string; mid: string; bottom: string; side: string; edge: string; glow: string };

export const TITLE_PALETTE: Palette = {
  top: '#e8456c',
  mid: '#9c0d38',
  bottom: '#4a0418',
  side: '#160a1a',
  edge: '#ff9fb6',
  /** Brand amaranth (--stv-amaranth in src/styles/global.css). */
  glow: '#9c0d38',
};

const VERTEX = /* glsl */ `
  varying vec3 vLocal;
  void main() {
    vLocal = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const FRAGMENT = /* glsl */ `
  uniform mat4 modelMatrix;
  uniform mat4 projectionMatrix;
  uniform sampler2D tField;
  uniform vec3 uBox;
  uniform float uSpread;
  uniform float uHalfDepth;
  uniform float uBevel;
  uniform float uTexel;
  uniform mat4 uInverseModel;
  uniform vec3 uFaceTop;
  uniform vec3 uFaceMid;
  uniform vec3 uFaceBottom;
  uniform vec3 uSide;
  uniform vec3 uEdge;
  uniform vec3 uGlowColor;
  uniform float uBold;
  uniform float uHalo;
  uniform float uShine;
  uniform float uGlow;
  uniform float uLit;
  uniform float uOpacity;
  uniform float uBloom;
  varying vec3 vLocal;

  float field(vec2 p) {
    vec2 uv = p / (uBox.xy * 2.0) + 0.5;
    return (texture2D(tField, uv).r - 0.5) * 2.0 * uSpread;
  }

  float solid(vec3 p) {
    vec2 w = vec2(field(p.xy) - uBold + uBevel, abs(p.z) - (uHalfDepth - uBevel));
    return min(max(w.x, w.y), 0.0) + length(max(w, 0.0)) - uBevel;
  }

  vec3 normalAt(vec3 p) {
    vec2 e = vec2(1.0, -1.0) * uTexel * 1.6;
    return normalize(
      e.xyy * solid(p + e.xyy) +
      e.yyx * solid(p + e.yyx) +
      e.yxy * solid(p + e.yxy) +
      e.xxx * solid(p + e.xxx)
    );
  }

  vec3 sky(vec3 dir) {
    float up = clamp(dir.y * 0.5 + 0.5, 0.0, 1.0);
    vec3 col = mix(vec3(1.0, 0.42, 0.32), vec3(0.32, 0.12, 0.55), smoothstep(0.45, 0.95, up));
    return mix(vec3(0.9, 0.25, 0.5), col, smoothstep(0.2, 0.5, up));
  }

  void main() {
    vec3 origin = (uInverseModel * vec4(cameraPosition, 1.0)).xyz;
    vec3 ray = normalize(vLocal - origin);
    vec3 p = vLocal;
    bool hit = false;
    float near = 1e3;

    for (int i = 0; i < 64; i++) {
      float d = solid(p);
      near = min(near, d);
      if (d < 0.003) { hit = true; break; }
      p += ray * max(d * 0.9, 0.006);
      if (any(greaterThan(abs(p), uBox + 0.02))) break;
    }

    if (!hit) {
      // Miss: a tight dark outline, then the amaranth glow fading out within the field's spread.
      float gap = max(near, 0.0);
      float core = 1.0 - smoothstep(0.06, 0.14, gap);
      float halo = exp(-gap / max(uHalo, 1e-4));
      // Fades out before the edge of the field, where the distance saturates, so the box never shows.
      float fade = 1.0 - smoothstep(0.55, 0.95, gap / max(uSpread - uBold, 0.001));
      float alpha = max(halo * 0.75, core * 0.95) * fade * (0.35 + 0.65 * uLit) * uOpacity;
      if (alpha < 0.02) discard;
      // Capped so the halo stays amaranth instead of blooming hot.
      vec3 glow = min(uGlowColor * (1.4 + 1.6 * uGlow), vec3(1.0));
      gl_FragColor = vec4(mix(glow, uGlowColor * 0.12, core), alpha);
      gl_FragDepth = gl_FragCoord.z;
      return;
    }

    vec3 n = normalAt(p);
    vec3 world = (modelMatrix * vec4(p, 1.0)).xyz;
    vec3 nw = normalize(mat3(modelMatrix) * n);
    vec3 view = normalize(cameraPosition - world);

    float facing = smoothstep(0.55, 0.92, n.z);
    float height = clamp(p.y / uBox.y * 0.5 + 0.5, 0.0, 1.0);
    vec3 face = mix(uFaceBottom, uFaceMid, smoothstep(0.0, 0.55, height));
    face = mix(face, uFaceTop, smoothstep(0.5, 0.95, height));
    vec3 side = uSide * (0.45 + 0.55 * height);
    vec3 base = mix(side, face, facing);

    vec3 key = normalize(vec3(-0.45, 0.55, 0.7));
    float diffuse = clamp(dot(nw, key), 0.0, 1.0);
    float fresnel = pow(1.0 - clamp(dot(nw, view), 0.0, 1.0), 3.0);
    vec3 reflected = reflect(-view, nw);
    float glint = pow(clamp(dot(reflected, normalize(vec3(0.15, 0.25, -1.0))), 0.0, 1.0), 28.0);
    float bevel = smoothstep(0.15, 0.55, abs(n.z)) * (1.0 - smoothstep(0.7, 0.96, abs(n.z)));

    vec3 col = base * (0.5 + 0.48 * diffuse);
    float lift = mix(1.0, 0.5, uBloom);
    col += sky(reflected) * (0.06 + fresnel * 0.42) * mix(0.5, 1.0, facing);
    // Seen head-on the glint covers the whole front face: kept for bevels and sides, faint on the face.
    col += vec3(1.0, 0.86, 0.66) * glint * 1.2 * mix(1.0, 0.2, facing) * lift;
    // Under bloom (lift) the bevel, side glow and highlights are damped, or they stack into a near-white face.
    col += uEdge * bevel * (1.3 + uGlow) * lift;
    col += uGlowColor * (1.0 - facing) * (0.6 + 2.4 * uGlow) * lift;

    float sweep = (world.x * 0.07 + world.y * 0.09 - uShine) * 7.0;
    // The sweep is tinted with the edge colour: white light over the face washed the red out.
    col += mix(uEdge, vec3(1.0), 0.25) * exp(-sweep * sweep) * facing * 0.5 * lift;
    col += uEdge * uGlow * 0.3 * (fresnel + facing * 0.3) * lift;

    col *= 0.22 + 0.78 * uLit;

    gl_FragColor = vec4(clamp(col, 0.0, 2.5), uOpacity);

    vec4 clip = projectionMatrix * viewMatrix * vec4(world, 1.0);
    gl_FragDepth = clip.z / clip.w * 0.5 + 0.5;
  }
`;

/** Palette hexes are sRGB (as in CSS): converted to the linear working space, OutputPass encodes them back. */
const tone = (hex: string) => new Color().setStyle(hex);

export type LetterMesh = Mesh<BoxGeometry, ShaderMaterial>;

/**
 * One letter as a raymarched bevelled solid inside a box that bounds its distance field. `bold` thickens the
 * strokes (world units, kept well below the field's spread); `halo` is the falloff of the outline glow; `bloom`
 * (0 or 1) says the scene runs through bloom, which damps the bright terms of the face.
 */
export function carveLetter(
  field: GlyphField,
  depth: number,
  bevel: number,
  palette: Palette,
  shine: { value: number },
  bold = 0,
  halo = 0.08,
  bloom = 0,
): LetterMesh {
  const inverse = new Matrix4();
  const material = new ShaderMaterial({
    uniforms: {
      tField: { value: field.texture },
      uBox: { value: new Vector3(field.width / 2, field.height / 2, depth / 2) },
      uSpread: { value: field.spread },
      uHalfDepth: { value: depth / 2 },
      uBevel: { value: bevel },
      uTexel: { value: field.texel },
      uInverseModel: { value: inverse },
      uFaceTop: { value: tone(palette.top) },
      uFaceMid: { value: tone(palette.mid) },
      uFaceBottom: { value: tone(palette.bottom) },
      uSide: { value: tone(palette.side) },
      uEdge: { value: tone(palette.edge) },
      uGlowColor: { value: tone(palette.glow) },
      uBold: { value: bold },
      uHalo: { value: halo },
      uShine: shine,
      uGlow: { value: 0 },
      uLit: { value: 0 },
      uOpacity: { value: 1 },
      uBloom: { value: bloom },
    },
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    // The halo blends over the monitors. The solid needs no depth writes: the raymarch occludes it against
    // itself, and nothing drawn after the letters sits behind them.
    transparent: true,
    depthWrite: false,
  });

  const mesh = new Mesh(new BoxGeometry(field.width, field.height, depth), material);
  mesh.onBeforeRender = () => {
    inverse.copy(mesh.matrixWorld).invert();
  };

  return mesh;
}
