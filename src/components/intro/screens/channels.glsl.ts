/**
 * Screen channel functions. Each returns an RGB colour for a uv in 0..1.
 * Palette: STV blues (sky #78c0e0, bell #449dd1, persian #192bc2) over coffee #160a1a.
 */
export const CHANNELS_GLSL = /* glsl */ `
  float h11(float n) { return fract(sin(n * 127.1) * 43758.5453); }
  float h21(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float vnoise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y);
  }

  const vec3 C_SKY = vec3(0.07, 0.30, 0.45);
  const vec3 C_BELL = vec3(0.03, 0.14, 0.26);
  const vec3 C_PERSIAN = vec3(0.01, 0.025, 0.2);
  const vec3 C_ASCII = vec3(0.19, 0.52, 0.75);

  // 0: static snow
  vec3 chStatic(vec2 uv, float t) {
    float n = h21(floor(uv * vec2(160.0, 120.0)) + floor(t * 24.0));
    float band = smoothstep(0.0, 0.1, abs(fract(uv.y * 0.6 - t * 0.3) - 0.5));
    return mix(C_BELL, C_SKY * 1.6, n) * (0.55 + 0.45 * band);
  }

  // 1: abstract flowing blobs
  vec3 chAbstract(vec2 uv, float t) {
    vec2 p = uv * 3.0;
    float a = vnoise(p + vec2(t * 0.35, 0.0));
    float b = vnoise(p * 1.7 - vec2(0.0, t * 0.5) + a * 2.0);
    float v = smoothstep(0.35, 0.75, b);
    vec3 col = mix(C_PERSIAN, C_BELL, v);
    return mix(col, C_SKY * 1.5, smoothstep(0.7, 0.95, a * b * 1.8));
  }

  // 2: ascii cells, glyph-like blocks whose density follows noise
  vec3 chAscii(vec2 uv, float t) {
    vec2 grid = vec2(48.0, 30.0);
    vec2 cell = floor(uv * grid);
    vec2 f = fract(uv * grid);
    float d = vnoise(cell * 0.18 + vec2(t * 0.4, t * 0.15));
    d = clamp(d * 0.8 + 0.1 + 0.1 * sin(cell.x * 0.3 + t), 0.0, 0.999);
    float pick = floor(d * 5.0);
    vec2 c = abs(f - 0.5);
    float g = 0.0;
    if (pick < 1.0) g = 0.0;
    else if (pick < 2.0) g = step(length(f - 0.5), 0.1);
    else if (pick < 3.0) g = step(c.y, 0.07) * step(c.x, 0.3);
    else if (pick < 4.0) g = max(step(c.y, 0.07) * step(c.x, 0.3), step(c.x, 0.07) * step(c.y, 0.3));
    else g = step(max(c.x, c.y), 0.32) * (1.0 - step(max(c.x, c.y), 0.16));
    return C_BELL * 0.15 + C_ASCII * g;
  }

  // 3: vector, a wireframe floor with a moving horizon and a spinning ring
  vec3 chVector(vec2 uv, float t) {
    vec2 p = uv - 0.5;
    float y = p.y - 0.08 * sin(t * 0.6);
    vec3 col = C_PERSIAN * 0.6;
    if (y < 0.0) {
      float z = 0.12 / max(-y, 0.01);
      vec2 l = abs(fract(vec2(p.x * z * 4.0, z + t * 1.2)) - 0.5);
      col += C_SKY * 1.4 * smoothstep(0.42, 0.5, max(l.x, l.y)) * clamp(2.0 / z, 0.0, 1.0);
    }
    float r = length(p * vec2(1.6, 1.0) - vec2(0.0, 0.12));
    float ring = 1.0 - smoothstep(0.0, 0.012, abs(r - 0.18 - 0.02 * sin(t * 2.0)));
    float ang = atan(p.y - 0.12, p.x * 1.6);
    ring *= step(0.0, sin(ang * 6.0 + t * 2.0));
    return col + C_ASCII * ring * 1.2;
  }
`;
