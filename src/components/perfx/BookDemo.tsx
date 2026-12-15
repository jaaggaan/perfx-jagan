"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { BookOpen, Download, Plus, Wand2 } from "lucide-react";
import { VIDEO } from "./videos";

// "Book a demo" page: the liquid-glass layout from the reference, in the landing's purple.
const PURPLE_GRADIENT = "linear-gradient(180deg, #b7acff, #8f80f0)";

/* ---------- Smoke Ring: full-viewport WebGL shader, ground #07070A, accents #9E6BFC and #EBE0FF ---------- */

const SHADER_VERT = `
attribute vec2 p;
void main() { gl_Position = vec4(p, 0.0, 1.0); }
`;

const SHADER_FRAG = `
precision highp float;
uniform vec2 uRes;
uniform float uTime;
uniform float uPtr;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vnoise(vec2 p) {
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
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 6; i++) {
    v += a * vnoise(p);
    p = p * 2.02 + vec2(3.1, 1.7);
    a *= 0.5;
  }
  return v;
}

void main() {
  vec2 uv = (gl_FragCoord.xy - 0.5 * uRes) / min(uRes.x, uRes.y);
  float t = uTime * 0.08;

  // Two-level domain warp drives the churn
  vec2 q = vec2(fbm(uv * 1.6 + t), fbm(uv * 1.6 + vec2(5.2, 1.3) - t));
  vec2 r = vec2(
    fbm(uv * 1.6 + 2.0 * q + vec2(1.7, 9.2) + t * 0.6),
    fbm(uv * 1.6 + 2.0 * q + vec2(8.3, 2.8) - t * 0.6)
  );
  float n = fbm(uv * 1.6 + 2.0 * r + uPtr * 0.25);

  // The radius sets only the band; the turbulence moves the surface
  float rad = length(uv);
  float turb = (n - 0.5) * 0.22;
  float d = abs(rad - 0.34 - turb);
  float band = smoothstep(0.16, 0.0, d);
  float core = smoothstep(0.06, 0.0, d);

  vec3 ground = vec3(7.0, 7.0, 10.0) / 255.0;
  vec3 purple = vec3(158.0, 107.0, 252.0) / 255.0;
  vec3 pale = vec3(235.0, 224.0, 255.0) / 255.0;

  vec3 col = ground + purple * band * (0.35 + 0.65 * n) * (1.0 + uPtr * 0.4);
  col = mix(col, pale, core * 0.8 * (0.5 + 0.5 * n));
  gl_FragColor = vec4(col, 1.0);
}
`;

function ShaderBg() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [noGl, setNoGl] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const gl = canvas.getContext("webgl");
    if (!gl) {
      setNoGl(true);
      return;
    }

    const compile = (type: number, src: string) => {
      const sh = gl.createShader(type)!;
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      return sh;
    };
    const prog = gl.createProgram()!;
    gl.attachShader(prog, compile(gl.VERTEX_SHADER, SHADER_VERT));
    gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, SHADER_FRAG));
    gl.linkProgram(prog);
    gl.useProgram(prog);

    // One oversized triangle covers the whole viewport
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, "p");
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

    const uRes = gl.getUniformLocation(prog, "uRes");
    const uTime = gl.getUniformLocation(prog, "uTime");
    const uPtr = gl.getUniformLocation(prog, "uPtr");

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(window.innerWidth * dpr);
      canvas.height = Math.floor(window.innerHeight * dpr);
      gl.viewport(0, 0, canvas.width, canvas.height);
    };
    resize();
    window.addEventListener("resize", resize);

    // Pointer movement raises a smoothed intensity; it relaxes when the pointer rests
    let ptr = 0;
    let target = 0;
    let lastMove = 0;
    const onMove = () => {
      target = 1;
      lastMove = performance.now();
    };
    window.addEventListener("pointermove", onMove);

    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const start = performance.now();
    let raf = 0;
    const draw = (now: number) => {
      if (now - lastMove > 600) target = 0;
      ptr += (target - ptr) * 0.06;
      gl.uniform2f(uRes, canvas.width, canvas.height);
      gl.uniform1f(uTime, reduce ? 0 : (now - start) / 1000);
      gl.uniform1f(uPtr, ptr);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      if (!reduce) raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointermove", onMove);
    };
  }, []);

  return (
    <div className="fixed inset-0 z-0 overflow-hidden" style={{ background: "#07070A" }}>
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" style={{ display: noGl ? "none" : "block" }} />
      {/* Fallback panel, shown only when no WebGL context can be created */}
      {noGl && (
        <div className="absolute inset-0" style={{ background: "radial-gradient(ellipse at 50% 50%, rgba(158,107,252,0.35), #07070A 60%)" }} />
      )}
    </div>
  );
}

// bookingForm: the real contact form, shown in the booking slot (the mock form below is the fallback).
export default function DemoPage({ bookingForm }: { bookingForm?: ReactNode }) {
  const [form, setForm] = useState(!!bookingForm);
  const [sent, setSent] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [company, setCompany] = useState("");
  const [spend, setSpend] = useState("");
  const valid = name.trim() && /^\S+@\S+\.\S+$/.test(email) && company.trim() && spend;
  const bookingRef = useRef<HTMLDivElement>(null);
  // "Book a demo" opens the booking slot; on the contact page it is already open, so scroll to it and focus the first field.
  const openBooking = () => {
    setForm(true);
    const el = bookingRef.current;
    if (!el) return;
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    el.querySelector<HTMLInputElement>('input:not([type="hidden"]):not([tabindex="-1"])')?.focus();
  };

  return (
    <main className="demo-root relative flex min-h-screen w-full bg-black text-white" style={{ fontFamily: '"Space Mono", monospace' }}>
      <style>{`
        /* Liquid glass, light tier */
        .liquid-glass {
          position: relative; overflow: hidden;
          background: rgba(255,255,255,0.01);
          background-blend-mode: luminosity;
          backdrop-filter: blur(4px); -webkit-backdrop-filter: blur(4px);
          border: none;
          box-shadow: inset 0 1px 1px rgba(255,255,255,0.1);
        }
        .liquid-glass::before {
          content: ""; position: absolute; inset: 0; border-radius: inherit; padding: 1.4px; pointer-events: none;
          background: linear-gradient(180deg, rgba(255,255,255,0.45) 0%, rgba(255,255,255,0.15) 20%, transparent 40%, transparent 60%, rgba(255,255,255,0.15) 80%, rgba(255,255,255,0.45) 100%);
          -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0);
          -webkit-mask-composite: xor; mask-composite: exclude;
        }
        /* Liquid glass, heavy tier for the big panels */
        .liquid-glass-strong {
          position: relative; overflow: hidden;
          background: rgba(255,255,255,0.01);
          background-blend-mode: luminosity;
          backdrop-filter: blur(50px); -webkit-backdrop-filter: blur(50px);
          border: none;
          box-shadow: 4px 4px 4px rgba(0,0,0,0.05), inset 0 1px 1px rgba(255,255,255,0.15);
        }
        .liquid-glass-strong::before {
          content: ""; position: absolute; inset: 0; border-radius: inherit; padding: 1.4px; pointer-events: none;
          background: linear-gradient(180deg, rgba(255,255,255,0.5) 0%, rgba(255,255,255,0.2) 20%, transparent 40%, transparent 60%, rgba(255,255,255,0.2) 80%, rgba(255,255,255,0.5) 100%);
          -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0);
          -webkit-mask-composite: xor; mask-composite: exclude;
        }
        .demo-root button, .demo-root a { transition: transform 0.2s ease, color 0.2s ease, background-color 0.2s ease; }
        .demo-root button:hover, .demo-root a:hover { transform: scale(1.05); }
        .demo-root button:active { transform: scale(0.95); }
        .demo-root input, .demo-root select { color: #fff; }
        .demo-root input::placeholder { color: rgba(255,255,255,0.4); }
        .demo-root select option { background: #0c0c10; }
      `}</style>

      {/* Background video: the planet loop from the landing, z-0 */}
      <ShaderBg />

      <div className="relative z-10 flex min-h-screen w-full flex-col md:flex-row">
        {/* Left column: headline and quote on the background */}
        <section className="flex min-h-screen w-full flex-col justify-center p-6 md:w-[40%] lg:p-12">
          {/* Left: headline and quote */}
          <div className="max-w-xl">
            <h1 className="text-[40px] font-medium leading-[1.08] tracking-[-0.04em] lg:text-[56px]">
              Predict the ads <br />
              <span className="italic text-white/80">that win before you spend.</span>
            </h1>
            <p className="mt-6 max-w-xl text-[16px] leading-relaxed text-white/70">
              Test your ads on a simulated Indian audience <span className="italic text-white/80">before a rupee goes live.</span>
            </p>
            <p className="mt-6 text-xs uppercase tracking-[0.2em] text-white/50">Built on India&apos;s own data · PerfX · backed by Digimuse</p>
          </div>
        </section>        {/* Right column: one large glass box holding every card */}
        <section className="flex min-h-screen w-full flex-col p-4 md:w-[60%] lg:p-6">
          <div className="liquid-glass-strong relative flex flex-1 flex-col rounded-3xl p-6 lg:p-8 [&>:not(span)]:relative">
            {/* Watermark inside the glass, tilted left, at its top-left */}
            <span className="pointer-events-none absolute left-0 top-0 z-0 whitespace-nowrap opacity-50" style={{ fontFamily: '"Anton SC", sans-serif', fontSize: "clamp(70px, 14vh, 150px)", letterSpacing: "-3px", lineHeight: 1, writingMode: "vertical-rl", transform: "rotate(180deg)", color: "#E6E0EE" }}>PERFX</span>
            {/* Nav and controls */}
            <div className="flex flex-col">
              <div className="flex flex-1 flex-col items-center justify-center text-center">
                <button onClick={openBooking} className="liquid-glass-strong inline-flex items-center gap-3 rounded-full py-2 pl-6 pr-2 text-[15px] font-semibold text-white">
                  Book a demo
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-white/15">
                    <Download className="h-4 w-4 text-white" />
                  </span>
                </button>
                <div className="mt-8 flex flex-wrap justify-center gap-3">
                  {["Audience simulation", "Ad prediction", "Calibrated bands"].map((t) => (
                    <span key={t} className="liquid-glass rounded-full px-4 py-2 text-xs text-white/80">{t}</span>
                  ))}
                </div>
              </div>
            </div>

            {/* Community card, or the booking form once Book a demo is pressed */}
            <div ref={bookingRef} className={bookingForm ? "mx-auto mt-10 w-full max-w-md" : "liquid-glass mx-auto mt-10 flex min-h-[120px] w-full max-w-md flex-col rounded-2xl p-5"}>
              {sent ? (
                <>
                  <p className="text-[15px] font-medium">Thanks, {name.split(" ")[0]}.</p>
                  <p className="mt-2 text-[12px] leading-relaxed text-white/60">We&apos;ll reply to {email} within one working day to set up your demo.</p>
                </>
              ) : form && bookingForm ? (
                bookingForm
              ) : form ? (
                <form
                  className="flex flex-col gap-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (valid) setSent(true);
                  }}
                >
                  <p className="text-[15px] font-medium">Book a demo</p>
                  <input className="liquid-glass h-9 rounded-lg bg-transparent px-3 text-[12px] outline-none" placeholder="Full name" value={name} onChange={(e) => setName(e.target.value)} />
                  <input className="liquid-glass h-9 rounded-lg bg-transparent px-3 text-[12px] outline-none" placeholder="Work email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
                  <input className="liquid-glass h-9 rounded-lg bg-transparent px-3 text-[12px] outline-none" placeholder="Brand or agency" value={company} onChange={(e) => setCompany(e.target.value)} />
                  <select className="liquid-glass h-9 rounded-lg bg-transparent px-3 text-[12px] outline-none" value={spend} onChange={(e) => setSpend(e.target.value)}>
                    <option value="">Monthly ad spend</option>
                    <option>Under ₹10 lakh</option>
                    <option>₹10 lakh to ₹50 lakh</option>
                    <option>Above ₹50 lakh</option>
                  </select>
                  <button type="submit" disabled={!valid} className="mt-1 h-9 rounded-full text-[12px] font-semibold text-[#14102a] disabled:cursor-not-allowed disabled:opacity-40" style={{ background: PURPLE_GRADIENT }}>
                    Request my demo
                  </button>
                </form>
              ) : (
                <div className="flex flex-col items-center justify-center text-center">
                  <p className="text-[15px] font-medium">Invite-only</p>
                  <p className="mt-2 max-w-sm text-[12px] leading-relaxed text-white/60">Onboarding Indian brands and agencies. Tell us about your ads and we&apos;ll set up your workspace.</p>
                </div>
              )}
            </div>

            {/* Bottom feature container */}
            <div className="liquid-glass mt-auto rounded-[2.5rem] p-4 lg:p-5">
              <div className="grid grid-cols-2 gap-3">
                <div className="liquid-glass rounded-3xl p-5">
                  <span className="mb-4 flex h-11 w-11 items-center justify-center rounded-full bg-white/10">
                    <Wand2 className="h-5 w-5 text-white" />
                  </span>
                  <p className="text-[14px] font-medium">Simulation</p>
                  <p className="mt-2 text-[12px] leading-relaxed text-white/60">Agents meet your ads, one simulated buyer at a time.</p>
                </div>
                <div className="liquid-glass rounded-3xl p-5">
                  <span className="mb-4 flex h-11 w-11 items-center justify-center rounded-full bg-white/10">
                    <BookOpen className="h-5 w-5 text-white" />
                  </span>
                  <p className="text-[14px] font-medium">Calibration</p>
                  <p className="mt-2 text-[12px] leading-relaxed text-white/60">Learning from live pilots and checked against real results.</p>
                </div>
              </div>

              <div className="liquid-glass mt-3 flex items-center gap-4 rounded-3xl p-3">
                <video className="h-16 w-24 shrink-0 rounded-xl object-cover" src={VIDEO.footer} autoPlay muted loop playsInline preload="auto" />
                <div className="min-w-0 flex-1">
                  <p className="text-[14px] font-medium">Ad prediction</p>
                  <p className="mt-1 text-[12px] leading-relaxed text-white/60">Predicted CTR with an 80% band, before a rupee goes live.</p>
                </div>
                <button onClick={openBooking} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[#14102a]" style={{ background: PURPLE_GRADIENT }} aria-label="Book a demo">
                  <Plus className="h-6 w-6" />
                </button>
              </div>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
