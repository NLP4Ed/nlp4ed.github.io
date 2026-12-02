// webgl2 bayer-dithered horizon background (based on magicui dither)
(function () {
  const VERTEX_SRC = `#version 300 es
void main() {
  vec2 corner = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0);
  gl_Position = vec4(corner, 0.0, 1.0);
}`;

  const FIELD_SRC = `#version 300 es
precision highp float;
uniform vec2 uView;
uniform vec2 uSize;
uniform float uTime;
out vec4 outColor;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash(i);
  float b = hash(i + vec2(1.0, 0.0));
  float c = hash(i + vec2(0.0, 1.0));
  float d = hash(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

float fbm(vec2 p) {
  float sum = 0.0;
  float amp = 0.5;
  mat2 turn = mat2(0.8, 0.6, -0.6, 0.8);
  for (int i = 0; i < 5; i++) {
    sum += amp * noise(p);
    p = turn * p * 2.0 + 11.7;
    amp *= 0.5;
  }
  return sum;
}

// horizon light field with drifting haze bands
float field(vec2 uv, float t) {
  vec2 p = uv * uSize;
  vec2 size = uSize;
  float r = max(min(size.x * 0.42, size.y * 0.8), 90.0);
  vec2 d = (p - vec2(0.5 * size.x, -0.15 * r)) / vec2(1.25 * r, r);
  float wobble = fbm(vec2(atan(d.y, d.x) * 1.8, t * 0.04)) - 0.5;
  float rim = length(d) * (1.0 + 0.14 * wobble);
  float sun = exp(-3.4 * max(rim - 0.42, 0.0)) * 0.78;
  float h = p.y / r;
  float drift = (fbm(vec2(p.x / 320.0, t * 0.03)) - 0.5) * 2.4;
  float band = 0.5 + 0.5 * sin(log(1.0 + 7.0 * h) * 8.0 - t * 0.45 + drift);
  float haze = smoothstep(0.25, 0.95, band) * exp(-1.9 * h) * 0.5;
  float ground = exp(-p.y / 22.0) * 0.32;
  float sides = smoothstep(0.0, 0.2, uv.x) * smoothstep(1.0, 0.8, uv.x);
  return (sun * (1.0 + haze) + haze * 0.35 + ground) * sides * (1.0 + 0.04 * sin(t * 0.4));
}

void main() {
  float v = field(gl_FragCoord.xy / uView, uTime);
  outColor = vec4(clamp(v, 0.0, 1.0), 0.0, 0.0, 1.0);
}`;

  const DITHER_SRC = `#version 300 es
precision highp float;
uniform sampler2D uField;
uniform vec2 uView;
uniform vec2 uSize;
uniform vec4 uStops[4];
uniform int uCount;
uniform float uIntensity;
uniform vec2 uPointer;
uniform float uPointerOn;
uniform int uMatrix;
out vec4 outColor;

float bayer(vec2 cell) {
  vec2 c = floor(cell);
  float sum = 0.0;
  float cells = float(uMatrix * uMatrix);
  float weight = cells * 0.25;
  int levels = uMatrix == 8 ? 3 : (uMatrix == 4 ? 2 : 1);
  for (int i = 0; i < 3; i++) {
    if (i >= levels) break;
    vec2 b = mod(c, 2.0);
    sum += weight * mod(2.0 * b.x + 3.0 * b.y, 4.0);
    c = floor(c * 0.5);
    weight *= 0.25;
  }
  return (sum + 0.5) / cells;
}

void main() {
  vec2 uv = gl_FragCoord.xy / uView;
  float base = texture(uField, uv).r;
  float halo = textureLod(uField, uv, 1.0).r * 0.45
    + textureLod(uField, uv, 2.2).r * 0.35
    + textureLod(uField, uv, 3.4).r * 0.2;
  float v = base + 0.55 * halo;
  float over = max(v - 0.85, 0.0);
  v = min(v, 0.85) + over / (1.0 + 4.0 * over);
  v = clamp(v * uIntensity, 0.0, 1.0);
  vec2 away = (uv - uPointer) * uSize;
  v = min(v + uPointerOn * exp(-dot(away, away) / 28000.0) * (0.28 + 0.4 * v), 1.0);
  v = max(v - 0.02, 0.0) / 0.98;
  float on = step(bayer(gl_FragCoord.xy), v);
  float at = v * float(uCount - 1);
  int i = int(min(floor(at), float(uCount - 2)));
  outColor = mix(uStops[i], uStops[i + 1], at - float(i)) * on;
}`;

  function compileShader(gl, type, source) {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      gl.deleteShader(shader);
      return null;
    }
    return shader;
  }

  function createProgram(gl, vsSource, fsSource) {
    const vs = compileShader(gl, gl.VERTEX_SHADER, vsSource);
    const fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSource);
    if (!vs || !fs) return null;
    const prog = gl.createProgram();
    if (!prog) return null;
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      gl.deleteProgram(prog);
      return null;
    }
    return prog;
  }

  function initDitherBackground() {
    const host = document.getElementById("dither-bg");
    if (!host) return;

    const canvas = document.createElement("canvas");
    canvas.className = "dither-canvas";
    canvas.setAttribute("aria-hidden", "true");

    const gl = canvas.getContext("webgl2", {
      alpha: true,
      premultipliedAlpha: true,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: "low-power",
    });

    if (!gl) {
      host.classList.add("dither-fallback");
      return;
    }

    const fieldProg = createProgram(gl, VERTEX_SRC, FIELD_SRC);
    const ditherProg = createProgram(gl, VERTEX_SRC, DITHER_SRC);
    if (!fieldProg || !ditherProg) {
      host.classList.add("dither-fallback");
      return;
    }

    host.appendChild(canvas);

    const fieldLoc = {
      uView: gl.getUniformLocation(fieldProg, "uView"),
      uSize: gl.getUniformLocation(fieldProg, "uSize"),
      uTime: gl.getUniformLocation(fieldProg, "uTime"),
    };

    const ditherLoc = {
      uField: gl.getUniformLocation(ditherProg, "uField"),
      uView: gl.getUniformLocation(ditherProg, "uView"),
      uSize: gl.getUniformLocation(ditherProg, "uSize"),
      uStops: gl.getUniformLocation(ditherProg, "uStops"),
      uCount: gl.getUniformLocation(ditherProg, "uCount"),
      uIntensity: gl.getUniformLocation(ditherProg, "uIntensity"),
      uPointer: gl.getUniformLocation(ditherProg, "uPointer"),
      uPointerOn: gl.getUniformLocation(ditherProg, "uPointerOn"),
      uMatrix: gl.getUniformLocation(ditherProg, "uMatrix"),
    };

    // offscreen field texture + fbo (mipmapped for bloom)
    const fieldTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, fieldTex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    const fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, fieldTex, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);

    // premultiplied slate rgba stops
    const stops = new Float32Array([
      0.58 * 0.12, 0.64 * 0.12, 0.72 * 0.12, 0.12,
      0.39 * 0.22, 0.45 * 0.22, 0.55 * 0.22, 0.22,
      0.20 * 0.34, 0.25 * 0.34, 0.33 * 0.34, 0.34,
      0.06 * 0.44, 0.09 * 0.44, 0.16 * 0.44, 0.44,
    ]);

    const DOT_SIZE = 2; // css px per dither cell
    const FIELD_SCALE = 0.55;
    const TARGET_FPS = 30;
    const FRAME_MS = 1000 / TARGET_FPS;
    const INTENSITY = 0.52;
    const SPEED = 0.7;

    let cssW = 1;
    let cssH = 1;
    let dotsW = 1;
    let dotsH = 1;
    let fieldW = 1;
    let fieldH = 1;

    function resize() {
      const rect = host.getBoundingClientRect();
      cssW = Math.max(1, Math.round(rect.width));
      cssH = Math.max(1, Math.round(rect.height));
      dotsW = Math.max(1, Math.round(cssW / DOT_SIZE));
      dotsH = Math.max(1, Math.round(cssH / DOT_SIZE));
      fieldW = Math.max(2, Math.round(cssW * FIELD_SCALE));
      fieldH = Math.max(2, Math.round(cssH * FIELD_SCALE));

      canvas.width = dotsW;
      canvas.height = dotsH;

      gl.bindTexture(gl.TEXTURE_2D, fieldTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, fieldW, fieldH, 0, gl.RED, gl.UNSIGNED_BYTE, null);
    }

    resize();
    window.addEventListener("resize", resize, { passive: true });

    const reducedMotion =
      window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let simTime = 10; // offset initial phase so field starts settled
    let lastDraw = 0;
    let rafId = 0;

    function render(now) {
      if (document.hidden) {
        rafId = requestAnimationFrame(render);
        return;
      }

      if (lastDraw && now - lastDraw < FRAME_MS) {
        rafId = requestAnimationFrame(render);
        return;
      }

      const dt = lastDraw ? Math.min((now - lastDraw) / 1000, 0.1) : 0;
      lastDraw = now;

      if (!reducedMotion) {
        simTime += dt * SPEED;
      }

      // pass 1: render light field into fbo
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.viewport(0, 0, fieldW, fieldH);
      gl.useProgram(fieldProg);
      gl.uniform2f(fieldLoc.uView, fieldW, fieldH);
      gl.uniform2f(fieldLoc.uSize, cssW, cssH);
      gl.uniform1f(fieldLoc.uTime, simTime);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      // rebuild mipmaps for bloom sampling
      gl.bindTexture(gl.TEXTURE_2D, fieldTex);
      gl.generateMipmap(gl.TEXTURE_2D);

      // pass 2: bayer 8x8 dither to screen
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, dotsW, dotsH);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(ditherProg);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, fieldTex);
      gl.uniform1i(ditherLoc.uField, 0);
      gl.uniform2f(ditherLoc.uView, dotsW, dotsH);
      gl.uniform2f(ditherLoc.uSize, cssW, cssH);
      gl.uniform4fv(ditherLoc.uStops, stops);
      gl.uniform1i(ditherLoc.uCount, 4);
      gl.uniform1f(ditherLoc.uIntensity, INTENSITY);
      gl.uniform2f(ditherLoc.uPointer, 0.5, 0.5);
      gl.uniform1f(ditherLoc.uPointerOn, 0);
      gl.uniform1i(ditherLoc.uMatrix, 8);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      if (!reducedMotion) {
        rafId = requestAnimationFrame(render);
      }
    }

    rafId = requestAnimationFrame(render);

    canvas.addEventListener("webglcontextlost", (e) => {
      e.preventDefault();
      cancelAnimationFrame(rafId);
      host.classList.add("dither-fallback");
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initDitherBackground);
  } else {
    initDitherBackground();
  }
})();
