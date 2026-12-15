"use client";

import { useRef, type ReactNode } from "react";
import { VIDEO } from "./videos";
import "./glass.css";

// Login page in the PerfX look: the landing's giraffe video on the left; the sign-in form is passed in (AuthForm).
export default function LoginPage({ form }: { form: ReactNode }) {

  // Same mouse-scrub as the landing: horizontal movement moves the video timeline (sensitivity 0.8), seeks chain on "seeked"
  const videoRef = useRef<HTMLVideoElement>(null);
  const lastX = useRef<number | null>(null);
  const pending = useRef<number | null>(null);
  const seeking = useRef(false);
  const seekTo = (t: number) => {
    const v = videoRef.current;
    if (!v) return;
    if (seeking.current) {
      pending.current = t;
      return;
    }
    seeking.current = true;
    v.currentTime = t;
  };
  const onScrubMove = (e: React.MouseEvent) => {
    const v = videoRef.current;
    if (!v || !v.duration) return;
    if (lastX.current === null) {
      lastX.current = e.clientX;
      return;
    }
    const dx = e.clientX - lastX.current;
    lastX.current = e.clientX;
    seekTo(Math.min(v.duration, Math.max(0, v.currentTime + (dx / window.innerWidth) * v.duration * 0.8)));
  };
  const onSeeked = () => {
    seeking.current = false;
    if (pending.current !== null && videoRef.current) {
      const t = pending.current;
      pending.current = null;
      seeking.current = true;
      videoRef.current.currentTime = t;
    }
  };

  return (
    <div className="login-root grid min-h-screen bg-[#070709] text-[#eef0f4] md:grid-cols-2" style={{ fontFamily: '"Space Mono", monospace' }}>
      <style>{`
        @keyframes lg-rise { from { opacity: 0; transform: translateY(14px); } to { opacity: 1; transform: none; } }
        .lg-rise { animation: lg-rise 0.9s cubic-bezier(.2,.7,.2,1) both; }
        .lg-rise-2 { animation-delay: 0.15s; }
        .lg-rise-3 { animation-delay: 0.3s; }
        @media (prefers-reduced-motion: reduce) { .lg-rise { animation: none; } }
      `}</style>

      {/* Left: giraffe showcase */}
      <section className="relative hidden overflow-hidden border-r border-white/5 md:block" onMouseMove={onScrubMove} onMouseLeave={() => (lastX.current = null)}>
        <video ref={videoRef} className="absolute inset-0 h-full w-full object-cover" src={VIDEO.hero} muted playsInline preload="auto" onSeeked={onSeeked} onLoadedData={() => videoRef.current?.pause()} />
        <div className="absolute inset-0" style={{ background: "linear-gradient(to bottom, rgba(7,7,9,0.2), rgba(7,7,9,0.85) 85%)" }} />
        <div className="absolute inset-x-0 bottom-0 p-12 lg:p-16 lg-rise">
          <p className="mb-4 text-[12px] font-semibold uppercase tracking-[0.22em] text-[#7fd6ff]">Know before you spend</p>
          <h2 className="max-w-xl text-[clamp(28px,3vw,44px)] font-medium leading-[1.12] tracking-[-0.02em]">
            Test your ads on a simulated Indian audience before a rupee goes live.
          </h2>
        </div>
      </section>

      {/* Right: log-in panel */}
      <section className="flex flex-col px-6 py-10 sm:px-12 lg:px-20">
        <img src="/brand/perfx-logo-transparent-white.svg" alt="PerfX" className="h-12 w-auto self-start lg-rise" />

        <div className="flex flex-1 flex-col justify-center">
          <div className="mx-auto w-full max-w-[420px]">
            <div className="lg-glass liquid-glass-strong rounded-3xl p-8 text-white lg-rise lg-rise-2">{form}</div>

          </div>
        </div>

        <a href="/" className="self-start text-[14px] text-[#9aa0ab] hover:text-white">← Back to the site</a>
      </section>
    </div>
  );
}
