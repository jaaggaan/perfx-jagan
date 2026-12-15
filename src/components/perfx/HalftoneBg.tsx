"use client";

import { useEffect, useRef } from "react";

// Halftone: a WebGL fragment shader. The canvas is floored to a 34-cell lattice; one fbm value per cell centre
// sets that cell's dot radius. Two-colour palette: ground #08090D, ink #DBE0EB. Pointer over the section lifts the dots.
const VERT = `#version 300 es
void main(){
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

const FRAG = `#version 300 es
precision highp float;
uniform vec2 uRes;
uniform float uTime;
uniform float uPointer;
out vec4 fragColor;

const float CELLS = 34.0;
const vec3 GROUND = vec3(8.0, 9.0, 13.0) / 255.0;   // #08090D
const vec3 INK = vec3(219.0, 224.0, 235.0) / 255.0;  // #DBE0EB
const vec3 DEEP = vec3(8.0, 10.0, 13.0) / 255.0;     // #080A0D

// Shared helpers: hashed value noise, six-octave fbm, two-level domain warp
float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash(i), b = hash(i + vec2(1.0, 0.0)), c = hash(i + vec2(0.0, 1.0)), d = hash(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}
float fbm(vec2 p) {
  float v = 0.0, a = 0.5;
  mat2 m = mat2(1.6, 1.2, -1.2, 1.6);
  for (int i = 0; i < 6; i++) {
    v += a * vnoise(p);
    p = m * p;
    a *= 0.5;
  }
  return v;
}
vec2 warp(vec2 p, float t) {
  vec2 q = vec2(fbm(p + vec2(0.0, t * 0.04)), fbm(p + vec2(5.2, 1.3)));
  return vec2(fbm(p + 2.0 * q + vec2(1.7, 9.2) + t * 0.03), fbm(p + 2.0 * q + vec2(8.3, 2.8) - t * 0.025));
}

void main() {
  vec2 lattice = gl_FragCoord.xy / uRes.x * CELLS;   // 34 cells across the width
  vec2 cell = floor(lattice);
  vec2 centre = cell + 0.5;                          // sample once at the cell centre
  float aspect = uRes.y / uRes.x;
  vec2 n = centre / CELLS * vec2(1.0, aspect) * 3.0;

  float t = uTime;
  vec2 w = warp(n + 0.25 * uPointer, t);
  float field = smoothstep(0.25, 0.75, fbm(n + 1.6 * (w - 0.5)));

  float radius = mix(0.04, 0.34, field) * (1.0 + 0.25 * uPointer);
  float d = length(fract(lattice) - 0.5);
  float aa = fwidth(d) * 1.5;
  float dotMask = 1.0 - smoothstep(radius - aa, radius + aa, d);

  vec3 col = mix(DEEP, GROUND, smoothstep(0.0, 1.0, field));
  col = mix(col, INK, dotMask * (0.18 + 0.32 * field));
  fragColor = vec4(col, 1.0);
}`;

function compile(gl: WebGL2RenderingContext, type: number, source: string) {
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

export default function HalftoneBg({ className = "" }: { className?: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    // No WebGL: the canvas stays empty and the ground colour behind it shows instead
    const gl = el.getContext("webgl2", { antialias: false, depth: false, premultipliedAlpha: false });
    if (!gl) return;

    const vs = compile(gl, gl.VERTEX_SHADER, VERT);
    const fs = compile(gl, gl.FRAGMENT_SHADER, FRAG);
    if (!vs || !fs) return;
    const program = gl.createProgram();
    if (!program) return;
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;
    gl.useProgram(program);

    const uRes = gl.getUniformLocation(program, "uRes");
    const uTime = gl.getUniformLocation(program, "uTime");
    const uPointer = gl.getUniformLocation(program, "uPointer");

    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0;
    let visible = true;
    let pointer = 0;
    let target = 0;
    const start = performance.now();

    const draw = (time: number) => {
      pointer += (target - pointer) * 0.06; // smoothed pointer intensity
      gl.uniform1f(uTime, time);
      gl.uniform1f(uPointer, pointer);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    const loop = (now: number) => {
      draw((now - start) / 1000);
      raf = visible ? requestAnimationFrame(loop) : 0;
    };

    const resize = () => {
      const rect = el.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      el.width = Math.max(1, Math.round(rect.width * dpr));
      el.height = Math.max(1, Math.round(rect.height * dpr));
      gl.viewport(0, 0, el.width, el.height);
      gl.uniform2f(uRes, el.width, el.height);
      if (reduce) draw(0); // reduced motion: one still frame
    };
    resize();
    if (!reduce) raf = requestAnimationFrame(loop);

    const host = el.parentElement;
    const enter = () => (target = 1);
    const leave = () => (target = 0);
    host?.addEventListener("pointerenter", enter);
    host?.addEventListener("pointerleave", leave);

    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(el);
    const visibility = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible && !reduce && !raf) raf = requestAnimationFrame(loop);
    });
    visibility.observe(el);

    return () => {
      cancelAnimationFrame(raf);
      resizeObserver.disconnect();
      visibility.disconnect();
      host?.removeEventListener("pointerenter", enter);
      host?.removeEventListener("pointerleave", leave);
      gl.useProgram(null);
      gl.deleteProgram(program);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
    };
  }, []);

  return <canvas ref={canvas} aria-hidden="true" className={`pointer-events-none absolute inset-0 h-full w-full ${className}`} />;
}
