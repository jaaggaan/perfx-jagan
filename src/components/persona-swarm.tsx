"use client";
import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import gsap from "gsap";

export type SwarmCounts = { total: number; seen: number; stopped: number; clicked: number; wouldBuy: number };

const COLORS = {
  wait: "#232836",
  past: "#4B5468",
  stop: "#3DDCFF",
  click: "#8B7BFF",
  buy: "#B6F36A",
} as const;
type State = keyof typeof COLORS;

/** Stable pseudo-random number in [0,1) for dot i. */
function h(i: number, k: number) {
  const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
  return x - Math.floor(x);
}

/**
 * Each dot is one simulated person. Dots light up as people react:
 * cyan = stopped scrolling, violet = clicked, lime = would buy, grey = scrolled past.
 * Positions follow a sunflower spiral so the swarm reads as one population.
 * `ambient` makes the dots twinkle on their own (sign-in page).
 */
export function PersonaSwarm({ counts, ambient = false, size = 300, className = "" }: { counts?: SwarmCounts; ambient?: boolean; size?: number; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const prev = useRef<State[]>([]);
  const n = Math.max(1, Math.min(600, counts?.total || size));

  const dots = useMemo(() => {
    const out: { x: number; y: number; order: number }[] = [];
    for (let i = 0; i < n; i++) {
      const r = Math.sqrt((i + 0.5) / n) * 46;
      const a = i * 2.39996323;
      out.push({ x: 50 + r * Math.cos(a), y: 50 + r * Math.sin(a) * 0.94, order: h(i, 1) });
    }
    return out;
  }, [n]);

  // Which dot is in which state, from the live counts. Dots activate in a fixed random order.
  const states = useMemo<State[]>(() => {
    const s: State[] = new Array(n).fill("wait");
    if (!counts) return s;
    const order = dots.map((d, i) => ({ i, o: d.order })).sort((a, b) => a.o - b.o).map((x) => x.i);
    const scale = n / Math.max(1, counts.total || n);
    const seen = Math.round(counts.seen * scale);
    const stop = Math.round(counts.stopped * scale);
    const click = Math.round(counts.clicked * scale);
    const buy = Math.round(counts.wouldBuy * scale);
    order.slice(0, seen).forEach((idx, k) => {
      s[idx] = k < buy ? "buy" : k < click ? "click" : k < stop ? "stop" : "past";
    });
    // Mix the outcomes spatially rather than in bands
    const seenIdx = order.slice(0, seen);
    const shuffled = [...seenIdx].sort((a, b) => h(a, 7) - h(b, 7));
    const vals = seenIdx.map((i) => s[i]);
    shuffled.forEach((idx, k) => (s[idx] = vals[k]));
    return s;
  }, [counts, dots, n]);

  useLayoutEffect(() => {
    const root = ref.current;
    if (!root || ambient) return;
    const els = root.querySelectorAll<HTMLSpanElement>("[data-dot]");
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    els.forEach((el, i) => {
      const st = states[i];
      if (prev.current[i] === st) return;
      const glow = st === "buy" ? "0 0 10px rgba(182,243,106,0.85)" : "0 0 0 rgba(0,0,0,0)";
      if (reduce || prev.current.length === 0) {
        gsap.set(el, { backgroundColor: COLORS[st], boxShadow: glow, scale: st === "past" ? 0.75 : st === "wait" ? 0.8 : 1 });
      } else {
        gsap.timeline()
          .to(el, { backgroundColor: COLORS[st], scale: 2, boxShadow: `0 0 16px ${COLORS[st]}`, duration: 0.25, ease: "power2.out", delay: Math.random() * 0.6 })
          .to(el, { scale: st === "past" ? 0.75 : 1, boxShadow: glow, duration: 0.6, ease: "elastic.out(1, 0.5)" });
      }
    });
    prev.current = states;
  }, [states, ambient]);

  useEffect(() => {
    const root = ref.current;
    if (!root || !ambient) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const els = Array.from(root.querySelectorAll<HTMLSpanElement>("[data-dot]"));
    const palette = [COLORS.stop, COLORS.stop, COLORS.click, COLORS.buy, COLORS.past];
    const ctx = gsap.context(() => {
      const tick = () => {
        for (let k = 0; k < 14; k++) {
          const el = els[Math.floor(Math.random() * els.length)];
          const c = palette[Math.floor(Math.random() * palette.length)];
          gsap.timeline()
            .to(el, { backgroundColor: c, scale: 1.8, boxShadow: `0 0 14px ${c}`, duration: 0.35, ease: "power2.out" })
            .to(el, { scale: 1, boxShadow: "0 0 0 rgba(0,0,0,0)", duration: 0.8 })
            .to(el, { backgroundColor: COLORS.wait, duration: 1.6, delay: 1.5 + Math.random() * 2 });
        }
      };
      tick();
      gsap.to({}, { duration: 0.45, repeat: -1, onRepeat: tick });
    }, root);
    return () => ctx.revert();
  }, [ambient, n]);

  return (
    <div ref={ref} className={`relative ${className}`} aria-hidden="true">
      {dots.map((d, i) => (
        <span
          key={i}
          data-dot
          className="absolute -ml-[4.5px] -mt-[4.5px] h-[9px] w-[9px] rounded-full"
          style={{ left: `${d.x}%`, top: `${d.y}%`, backgroundColor: COLORS.wait }}
        />
      ))}
    </div>
  );
}

export const SWARM_LEGEND = [
  { label: "Waiting", color: COLORS.wait },
  { label: "Scrolled past", color: COLORS.past },
  { label: "Stopped", color: COLORS.stop },
  { label: "Clicked", color: COLORS.click },
  { label: "Would buy", color: COLORS.buy },
];
