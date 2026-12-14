"use client";
import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import gsap from "gsap";

export type SwarmCounts = { total: number; seen: number; stopped: number; clicked: number; wouldBuy: number };

// Theme-aware: the values are CSS variables set for light and dark in globals.css
const COLORS = {
  wait: "var(--s-wait)",
  past: "var(--s-past)",
  stop: "var(--s-stop)",
  click: "var(--s-click)",
  buy: "var(--s-buy)",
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
 * `columns` lays the people out in a grid instead (the live run screen), one dot per person.
 */
export function PersonaSwarm({ counts, ambient = false, size = 300, className = "", columns }: { counts?: SwarmCounts; ambient?: boolean; size?: number; className?: string; columns?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const prev = useRef<State[]>([]);
  const n = Math.max(1, Math.min(600, counts?.total || size));
  const dot = n >= 200 ? 5 : n >= 100 ? 4 : 3; // px; small discs get small dots

  const dots = useMemo(() => {
    const out: { x: number; y: number; order: number }[] = [];
    for (let i = 0; i < n; i++) {
      const r = Math.sqrt((i + 0.5) / n) * 46;
      const a = i * 2.39996323;
      // Rounded to 2 decimals so the server HTML and the browser agree (long floats got shortened in the HTML
      // and React reported a hydration mismatch)
      out.push({ x: Math.round((50 + r * Math.cos(a)) * 100) / 100, y: Math.round((50 + r * Math.sin(a)) * 100) / 100, order: h(i, 1) });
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
    const first = prev.current.length === 0;
    els.forEach((el, i) => {
      const st = states[i];
      if (prev.current[i] === st) return;
      const rest = st === "past" ? 0.75 : st === "wait" ? 0.8 : 1;
      const apply = () => {
        el.style.backgroundColor = COLORS[st];
        el.style.boxShadow = st === "buy" ? `0 0 10px ${COLORS.buy}` : "none";
      };
      if (reduce || first) {
        apply();
        gsap.set(el, { scale: rest });
      } else {
        const delay = Math.random() * 0.6;
        gsap.delayedCall(delay, apply);
        gsap.timeline({ delay }).to(el, { scale: 2, duration: 0.22, ease: "power2.out" }).to(el, { scale: rest, duration: 0.6, ease: "elastic.out(1, 0.5)" });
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
        for (let k = 0; k < Math.max(2, Math.round(els.length / 30)); k++) {
          const el = els[Math.floor(Math.random() * els.length)];
          const c = palette[Math.floor(Math.random() * palette.length)];
          el.style.backgroundColor = c;
          el.style.boxShadow = `0 0 12px ${c}`;
          gsap.timeline().to(el, { scale: 1.8, duration: 0.35, ease: "power2.out" }).to(el, { scale: 1, duration: 0.8 });
          gsap.delayedCall(1.6 + Math.random() * 2.5, () => {
            el.style.backgroundColor = COLORS.wait;
            el.style.boxShadow = "none";
          });
        }
      };
      tick();
      gsap.to({}, { duration: 0.45, repeat: -1, onRepeat: tick });
    }, root);
    return () => ctx.revert();
  }, [ambient, n]);

  if (columns) {
    return (
      <div ref={ref} className={`grid gap-1.5 ${className}`} style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }} aria-hidden="true">
        {dots.map((_, i) => (
          <span key={i} data-dot className="h-2 w-2 justify-self-center rounded-full transition-[background-color,box-shadow] duration-500" style={{ backgroundColor: COLORS.wait }} />
        ))}
      </div>
    );
  }

  return (
    <div className={`flex items-center justify-center ${className || "absolute inset-0"}`} aria-hidden="true">
      <div ref={ref} className="relative aspect-square h-full max-h-full max-w-full">
      {dots.map((d, i) => (
        <span
          key={i}
          data-dot
          className="absolute rounded-full transition-[background-color,box-shadow] duration-500"
          style={{ left: `${d.x}%`, top: `${d.y}%`, width: dot, height: dot, marginLeft: -dot / 2, marginTop: -dot / 2, backgroundColor: COLORS.wait }}
        />
      ))}
      </div>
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
