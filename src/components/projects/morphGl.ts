import { easeInOutQuint } from './morph';

// Noise dissolve between two images (reference: componentes21st.txt, morph-gallery).
// One full-screen pass, two textures. An fbm field gives each pixel a threshold that
// the progress sweeps past; the threshold is biased by the incoming frame's luminance,
// so its bright areas burn through first.
//
// Lifecycle differs from the reference on purpose: the WebGL context lives only for
// one transition. runMorph creates it, plays the dissolve and releases everything
// (textures, buffer, program, context). An idle detail page holds no GPU state.

/** Live GPU objects; e2e reads them through window.__morphStats (leak check). */
export const morphStats = { contexts: 0, textures: 0, programs: 0, buffers: 0 };

const VERT = `
attribute vec2 a_position;
varying vec2 v_uv;
void main() {
  v_uv = a_position * 0.5 + 0.5;
  gl_Position = vec4(a_position, 0.0, 1.0);
}
`;

const FRAG = `
precision highp float;

uniform sampler2D u_from;
uniform sampler2D u_to;
uniform float u_progress;
uniform vec2 u_resolution;
uniform float u_fromAspect;
uniform float u_toAspect;
uniform float u_scale;
uniform float u_direction;
uniform float u_edge;
uniform float u_drift;

varying vec2 v_uv;

vec3 permute(vec3 x) {
  return mod(((x * 34.0) + 1.0) * x, 289.0);
}

float snoise(vec2 v) {
  const vec4 C = vec4(
    0.211324865405187,
    0.366025403784439,
   -0.577350269189626,
    0.024390243902439
  );
  vec2 i  = floor(v + dot(v, C.yy));
  vec2 x0 = v - i + dot(i, C.xx);
  vec2 i1 = (x0.x > x0.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
  vec4 x12 = x0.xyxy + C.xxzz;
  x12.xy -= i1;
  i = mod(i, 289.0);
  vec3 p = permute(
    permute(i.y + vec3(0.0, i1.y, 1.0)) + i.x + vec3(0.0, i1.x, 1.0)
  );
  vec3 m = max(0.5 - vec3(dot(x0, x0), dot(x12.xy, x12.xy), dot(x12.zw, x12.zw)), 0.0);
  m = m * m;
  m = m * m;
  vec3 x  = 2.0 * fract(p * C.www) - 1.0;
  vec3 h  = abs(x) - 0.5;
  vec3 ox = floor(x + 0.5);
  vec3 a0 = x - ox;
  m *= 1.79284291400159 - 0.85373472095314 * (a0 * a0 + h * h);
  vec3 g;
  g.x  = a0.x  * x0.x  + h.x  * x0.y;
  g.yz = a0.yz * x12.xz + h.yz * x12.yw;
  return 130.0 * dot(m, g);
}

float fbm(vec2 v) {
  float value = 0.0;
  float amplitude = 0.5;
  for (int i = 0; i < 5; i++) {
    value += amplitude * snoise(v);
    v *= 2.0;
    amplitude *= 0.5;
  }
  return value;
}

// Drift pushes UVs past the image edge; reflect instead of clamping (no streaks).
// Done here because MIRRORED_REPEAT is illegal on NPOT textures in WebGL1.
vec2 mirror(vec2 uv) {
  return 1.0 - abs(1.0 - mod(uv, 2.0));
}

vec2 coverUV(vec2 uv, float imgAspect) {
  float canvasAspect = u_resolution.x / u_resolution.y;
  vec2 scale = (canvasAspect > imgAspect)
    ? vec2(1.0, imgAspect / canvasAspect)
    : vec2(canvasAspect / imgAspect, 1.0);
  return mirror((uv - 0.5) * scale + 0.5);
}

void main() {
  // Widen the sweep by one edge at each end: progress 0 and 1 are pure frames.
  float adjusted = u_progress * (1.0 + 2.0 * u_edge) - u_edge;

  float noise = fbm(v_uv * u_scale + vec2(0.0, u_progress * u_direction)) * 0.5 + 0.5;
  noise = smoothstep(
    0.0,
    2.0,
    length(texture2D(u_to, coverUV(v_uv, u_toAspect)).rgb) + noise
  );

  float mixFactor = 1.0 - smoothstep(adjusted - u_edge, adjusted + u_edge, noise);

  vec2 fromUV = coverUV(
    v_uv + vec2(0.0, noise * u_progress * u_drift * u_direction),
    u_fromAspect
  );
  vec2 toUV = coverUV(
    v_uv + vec2(0.0, noise * (1.0 - u_progress) * -0.5 * u_drift * u_direction),
    u_toAspect
  );

  gl_FragColor = mix(texture2D(u_from, fromUV), texture2D(u_to, toUV), mixFactor);
}
`;

function compile(gl: WebGLRenderingContext, type: number, src: string): WebGLShader {
  const shader = gl.createShader(type);
  if (!shader) throw new Error('could not create shader');
  gl.shaderSource(shader, src);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(shader);
    gl.deleteShader(shader);
    throw new Error('shader compile failed: ' + log);
  }
  return shader;
}

/** crossOrigin so CDN images (Sanity sends CORS) can be uploaded; a host without
 *  CORS rejects here, and the gallery falls back to a fade. */
export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('could not load ' + src));
    img.src = src;
  });
}

export interface MorphOptions {
  direction: 1 | -1;
  duration?: number;
  noiseScale?: number;
  edge?: number;
  drift?: number;
}

export interface MorphRun {
  /** true when the dissolve reached its last frame, false when disposed early or lost. */
  done: Promise<boolean>;
  /** Releases every GPU object and the context. Idempotent; always call it. */
  dispose(): void;
}

/** Plays one dissolve on `canvas` (sized from its CSS box). Throws (after releasing)
 *  when WebGL or the program is unavailable. The caller must dispose() the run. */
export function runMorph(
  canvas: HTMLCanvasElement,
  from: HTMLImageElement,
  to: HTMLImageElement,
  { direction, duration = 1200, noiseScale = 3.5, edge = 0.15, drift = 0.5 }: MorphOptions,
): MorphRun {
  const gl = canvas.getContext('webgl', { alpha: false, antialias: false }) as WebGLRenderingContext | null;
  if (!gl) throw new Error('no webgl');
  morphStats.contexts++;

  let program: WebGLProgram | null = null;
  let buffer: WebGLBuffer | null = null;
  const textures: WebGLTexture[] = [];
  let raf = 0;
  let released = false;
  let settled = false;
  let resolveDone: (ok: boolean) => void = () => {};
  const done = new Promise<boolean>((r) => (resolveDone = r));
  const finish = (ok: boolean) => {
    if (settled) return;
    settled = true;
    resolveDone(ok);
  };

  const release = (ok: boolean) => {
    if (released) return;
    released = true;
    cancelAnimationFrame(raf);
    canvas.removeEventListener('webglcontextlost', onLost);
    for (const t of textures) gl.deleteTexture(t);
    morphStats.textures -= textures.length;
    textures.length = 0;
    if (buffer) {
      gl.deleteBuffer(buffer);
      morphStats.buffers--;
    }
    if (program) {
      gl.deleteProgram(program);
      morphStats.programs--;
    }
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    morphStats.contexts--;
    finish(ok);
  };
  const onLost = (e: Event) => {
    e.preventDefault();
    release(false);
  };
  canvas.addEventListener('webglcontextlost', onLost);

  try {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.max(1, Math.round(canvas.clientWidth * dpr));
    canvas.height = Math.max(1, Math.round(canvas.clientHeight * dpr));
    gl.viewport(0, 0, canvas.width, canvas.height);

    const vert = compile(gl, gl.VERTEX_SHADER, VERT);
    const frag = compile(gl, gl.FRAGMENT_SHADER, FRAG);
    program = gl.createProgram();
    if (!program) throw new Error('could not create program');
    morphStats.programs++;
    gl.attachShader(program, vert);
    gl.attachShader(program, frag);
    gl.linkProgram(program);
    gl.deleteShader(vert);
    gl.deleteShader(frag);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      throw new Error('program link failed: ' + gl.getProgramInfoLog(program));
    }
    gl.useProgram(program);

    buffer = gl.createBuffer();
    morphStats.buffers++;
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(program, 'a_position');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

    const u = (name: string) => gl.getUniformLocation(program!, 'u_' + name);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    [from, to].forEach((img, unit) => {
      const tex = gl.createTexture();
      if (!tex) throw new Error('could not create texture');
      textures.push(tex);
      morphStats.textures++;
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      // Throws a SecurityError on a tainted (non-CORS) image: caller falls back.
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
      // NPOT photos: clamp + linear is the only legal pair in WebGL1.
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    });
    gl.uniform1i(u('from'), 0);
    gl.uniform1i(u('to'), 1);
    const aspect = (img: HTMLImageElement) => img.naturalWidth / Math.max(img.naturalHeight, 1);
    gl.uniform1f(u('fromAspect'), aspect(from));
    gl.uniform1f(u('toAspect'), aspect(to));
    gl.uniform2f(u('resolution'), canvas.width, canvas.height);
    gl.uniform1f(u('scale'), noiseScale);
    gl.uniform1f(u('direction'), direction);
    gl.uniform1f(u('edge'), Math.max(edge, 0.001));
    gl.uniform1f(u('drift'), drift);
    const uProgress = u('progress');

    const draw = (p: number) => {
      gl.uniform1f(uProgress, p);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    };
    draw(0); // first frame equals the outgoing image: no flash when the canvas appears
    const startedAt = performance.now();
    const frame = () => {
      if (released) return;
      const t = (performance.now() - startedAt) / Math.max(duration, 1);
      draw(easeInOutQuint(t));
      // The last frame stays on screen until the caller swaps the DOM image in
      // and calls dispose(): releasing here would blank the canvas first.
      if (t >= 1) finish(true);
      else raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
  } catch (err) {
    release(false);
    throw err;
  }

  return { done, dispose: () => release(false) };
}
