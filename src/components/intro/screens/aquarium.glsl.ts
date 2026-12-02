/**
 * Aquarium channel for the big screen: noise caustics, slanted light rays and fish drawn as small
 * animated points. Needs h11, h21 and vnoise from the channel library.
 */
export const AQUARIUM_GLSL = /* glsl */ `
  float caustic(vec2 p, float t) {
    float a = vnoise(p * 3.0 + vec2(t * 0.25, t * 0.15));
    float b = vnoise(p * 3.9 - vec2(t * 0.2, -t * 0.3) + a * 1.5);
    return pow(1.0 - clamp(abs(a - b) * 3.0, 0.0, 1.0), 6.0);
  }

  float fishPoints(vec2 uv, float t) {
    float acc = 0.0;
    for (int i = 0; i < 18; i++) {
      float fi = float(i);
      float speed = 0.02 + 0.05 * h11(fi + 1.0);
      float dir = h11(fi + 9.0) > 0.5 ? 1.0 : -1.0;
      float x = fract(h11(fi + 3.0) + t * speed * dir);
      float y = 0.15 + 0.7 * h11(fi + 5.0) + 0.04 * sin(t * (0.6 + h11(fi)) + fi);
      float size = 0.004 + 0.004 * h11(fi + 7.0);
      acc += 1.0 - smoothstep(0.0, size * 1.8, length((uv - vec2(x, y)) * vec2(1.6, 1.0)));
      acc += 0.5 * (1.0 - smoothstep(0.0, size * 1.2, length((uv - vec2(x - dir * 0.012, y)) * vec2(1.6, 1.0))));
    }
    return acc;
  }

  vec3 chAquarium(vec2 uv, float t) {
    vec3 col = mix(vec3(0.005, 0.03, 0.12), vec3(0.05, 0.28, 0.42), smoothstep(0.0, 1.0, uv.y));
    col += vec3(0.25, 0.6, 0.8) * caustic(uv * vec2(1.6, 1.0), t) * (0.15 + 0.6 * uv.y);
    float ray = vnoise(vec2((uv.x + uv.y * 0.35) * 9.0, t * 0.15));
    col += vec3(0.2, 0.5, 0.7) * smoothstep(0.55, 0.9, ray) * pow(clamp(uv.y, 0.0, 1.0), 1.5) * 0.35;
    col += vec3(0.47, 0.75, 0.88) * fishPoints(uv, t) * 0.9;
    return col;
  }
`;
