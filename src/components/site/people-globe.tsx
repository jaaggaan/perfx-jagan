"use client";
import { useEffect, useRef } from "react";

/**
 * PerfX brand visual: a slowly turning globe of simulated shoppers.
 * Faint dots are the population; brighter nodes are people. Signals travel between people as
 * arrowed arcs, and a small card pops up when a person reacts. All people are SAMPLE / illustrative.
 * Canvas 2D, no dependencies. Pauses off-screen; draws one still frame under reduced motion.
 */

const PEOPLE = [
  ["Ananya", 27, "Pune", "clicked"],
  ["Rohit", 31, "Mumbai", "stopped"],
  ["Sneha", 24, "Indore", "would buy"],
  ["Imran", 29, "Lucknow", "clicked"],
  ["Kavya", 34, "Hubballi", "stopped"],
  ["Manoj", 26, "Bhilwara", "would buy"],
  ["Pooja", 22, "Nashik", "stopped"],
  ["Ravi", 38, "Patna", "clicked"],
  ["Meera", 30, "Kochi", "would buy"],
  ["Arjun", 25, "Jaipur", "stopped"],
  ["Fatima", 28, "Hyderabad", "clicked"],
  ["Vikram", 41, "Ludhiana", "would buy"],
  ["Divya", 23, "Coimbatore", "clicked"],
  ["Karan", 33, "Surat", "stopped"],
  ["Ishita", 26, "Kolkata", "would buy"],
  ["Suresh", 45, "Madurai", "stopped"],
  ["Neha", 29, "Bhopal", "clicked"],
  ["Aman", 21, "Ranchi", "would buy"],
  ["Lakshmi", 36, "Vizag", "clicked"],
  ["Tanvir", 27, "Guwahati", "stopped"],
  ["Riya", 24, "Chandigarh", "would buy"],
  ["Gopal", 39, "Raipur", "clicked"],
] as const;

const COLORS = ["#8b7bff", "#3ddcff", "#b6f36a"];
const REACT_COLOR: Record<string, string> = { stopped: "#3ddcff", clicked: "#8b7bff", "would buy": "#b6f36a" }; // same as the app: stop = cyan, click = violet, buy = lime

type Pt = { x: number; y: number; z: number };
type Link = { a: number; b: number; born: number };
type Pop = { p: number; born: number };

function fib(n: number): Pt[] {
  const out: Pt[] = [];
  const g = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < n; i++) {
    const y = 1 - (i / (n - 1)) * 2;
    const r = Math.sqrt(1 - y * y);
    out.push({ x: Math.cos(g * i) * r, y, z: Math.sin(g * i) * r });
  }
  return out;
}

export function PeopleGlobe({ className = "", dots = 900, people = 22, speed = 1, cards = true, label }: { className?: string; dots?: number; people?: number; speed?: number; cards?: boolean; label?: string }) {
  const wrap = useRef<HTMLDivElement>(null);
  const cvs = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = cvs.current!;
    const box = wrap.current!;
    const ctx = canvas.getContext("2d")!;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const pts = fib(dots);
    const step = Math.floor(dots / people);
    const pIdx = Array.from({ length: people }, (_, i) => (i * step + 7) % dots);
    let W = 0,
      H = 0,
      R = 0,
      cx = 0,
      cy = 0;
    let rot = 0.6;
    const tilt = 0.38;
    let links: Link[] = [];
    let pops: Pop[] = [];
    let last = 0;
    let nextLink = 0;
    let lastTarget = 0;
    let raf = 0;
    let visible = true;

    const resize = () => {
      const r = box.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = r.width;
      H = r.height;
      canvas.width = W * dpr;
      canvas.height = H * dpr;
      canvas.style.width = W + "px";
      canvas.style.height = H + "px";
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      R = Math.min(W, H) * 0.42;
      cx = W / 2;
      cy = H / 2;
    };

    const proj = (p: Pt) => {
      const c = Math.cos(rot),
        s = Math.sin(rot);
      const x1 = p.x * c + p.z * s;
      const z1 = -p.x * s + p.z * c;
      const ct = Math.cos(tilt),
        st = Math.sin(tilt);
      const y2 = p.y * ct - z1 * st;
      const z2 = p.y * st + z1 * ct;
      return { sx: cx + x1 * R, sy: cy + y2 * R, z: z2 };
    };

    const frontPeople = () => pIdx.map((d, i) => ({ i, pr: proj(pts[d]) })).filter((o) => o.pr.z > 0.15);

    const spawn = (now: number) => {
      const front = frontPeople();
      if (front.length < 2) return;
      const from = front.find((f) => f.i === lastTarget) ?? front[Math.floor(Math.random() * front.length)];
      const others = front.filter((f) => f.i !== from.i).sort((a, b) => Math.hypot(a.pr.sx - from.pr.sx, a.pr.sy - from.pr.sy) - Math.hypot(b.pr.sx - from.pr.sx, b.pr.sy - from.pr.sy));
      const to = others[Math.min(others.length - 1, 1 + Math.floor(Math.random() * 3))];
      links.push({ a: from.i, b: to.i, born: now });
      lastTarget = to.i;
    };

    const draw = (now: number) => {
      ctx.clearRect(0, 0, W, H);
      // halo
      const g = ctx.createRadialGradient(cx, cy, R * 0.2, cx, cy, R * 1.25);
      g.addColorStop(0, "rgba(123,104,245,0.10)");
      g.addColorStop(1, "rgba(123,104,245,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      // rim
      ctx.beginPath();
      ctx.arc(cx, cy, R, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(139,123,255,0.18)";
      ctx.lineWidth = 1;
      ctx.stroke();

      // population dots
      for (const p of pts) {
        const q = proj(p);
        const f = (q.z + 1) / 2;
        ctx.globalAlpha = 0.06 + f * f * 0.5;
        ctx.fillStyle = q.z > 0 ? "#c9c3ff" : "#5d6170";
        ctx.beginPath();
        ctx.arc(q.sx, q.sy, 0.6 + f * 0.9, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // links: arc lifted off the sphere, drawn progressively with a travelling arrow
      links = links.filter((l) => now - l.born < 3200);
      for (const l of links) {
        const A = proj(pts[pIdx[l.a]]),
          B = proj(pts[pIdx[l.b]]);
        if (A.z < 0 || B.z < 0) continue;
        const age = now - l.born;
        const prog = Math.min(1, age / 800);
        const fade = age > 2200 ? 1 - (age - 2200) / 1000 : 1;
        const mx = (A.sx + B.sx) / 2,
          my = (A.sy + B.sy) / 2;
        const dx = mx - cx,
          dy = my - cy;
        const d = Math.hypot(dx, dy) || 1;
        const lift = 0.35 * Math.hypot(B.sx - A.sx, B.sy - A.sy);
        const qx = mx + (dx / d) * lift,
          qy = my + (dy / d) * lift;
        const col = COLORS[l.b % 3];
        ctx.strokeStyle = col;
        ctx.globalAlpha = 0.85 * fade;
        ctx.lineWidth = 1.4;
        ctx.setLineDash([]);
        ctx.beginPath();
        const N = 28;
        let px = A.sx,
          py = A.sy;
        ctx.moveTo(px, py);
        for (let k = 1; k <= N * prog; k++) {
          const t = k / N;
          px = (1 - t) * (1 - t) * A.sx + 2 * (1 - t) * t * qx + t * t * B.sx;
          py = (1 - t) * (1 - t) * A.sy + 2 * (1 - t) * t * qy + t * t * B.sy;
          ctx.lineTo(px, py);
        }
        ctx.stroke();
        // arrow head at the leading point
        const t = Math.max(0.02, prog);
        const tx = 2 * (1 - t) * (qx - A.sx) + 2 * t * (B.sx - qx);
        const ty = 2 * (1 - t) * (qy - A.sy) + 2 * t * (B.sy - qy);
        const ang = Math.atan2(ty, tx);
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(px - 7 * Math.cos(ang - 0.45), py - 7 * Math.sin(ang - 0.45));
        ctx.lineTo(px - 7 * Math.cos(ang + 0.45), py - 7 * Math.sin(ang + 0.45));
        ctx.closePath();
        ctx.fill();
        if (prog >= 1 && !pops.some((p) => p.p === l.b && now - p.born < 2000)) pops.push({ p: l.b, born: now });
      }
      ctx.globalAlpha = 1;

      // people nodes
      const active = new Set(links.map((l) => l.b).concat(links.map((l) => l.a)));
      pIdx.forEach((d, i) => {
        const q = proj(pts[d]);
        if (q.z < -0.05) return;
        const f = (q.z + 1) / 2;
        const col = COLORS[i % 3];
        const r = (active.has(i) ? 9 : 6.5) * (0.6 + 0.5 * f);
        ctx.globalAlpha = 0.35 + 0.65 * f;
        ctx.fillStyle = "#0b0c13";
        ctx.strokeStyle = col;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(q.sx, q.sy, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        if (r > 6) {
          ctx.fillStyle = col;
          ctx.font = `600 ${Math.round(r * 1.05)}px ui-sans-serif, system-ui`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(PEOPLE[i % PEOPLE.length][0][0], q.sx, q.sy + 0.5);
        }
        if (active.has(i)) {
          ctx.globalAlpha = 0.25 * f;
          ctx.beginPath();
          ctx.arc(q.sx, q.sy, r + 6 + 3 * Math.sin(now / 200), 0, Math.PI * 2);
          ctx.stroke();
        }
      });
      ctx.globalAlpha = 1;

      // reaction cards
      if (cards) {
        pops = pops.filter((p) => now - p.born < 2000);
        for (const p of pops) {
          const q = proj(pts[pIdx[p.p]]);
          if (q.z < 0.05) continue;
          const age = now - p.born;
          const a = Math.min(1, age / 200) * (age > 1600 ? 1 - (age - 1600) / 400 : 1);
          const [name, ageY, city, react] = PEOPLE[p.p % PEOPLE.length];
          const l1 = `${name}, ${ageY} · ${city}`;
          ctx.font = "600 11px ui-sans-serif, system-ui";
          const w = Math.max(ctx.measureText(l1).width, 70) + 22;
          const h = 38;
          let x = q.sx + 14,
            y = q.sy - h - 8 - (1 - a) * 6;
          if (x + w > W - 4) x = q.sx - w - 14;
          if (y < 4) y = q.sy + 12;
          ctx.globalAlpha = a;
          ctx.fillStyle = "rgba(12,13,20,0.92)";
          ctx.strokeStyle = "rgba(255,255,255,0.14)";
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.roundRect(x, y, w, h, 8);
          ctx.fill();
          ctx.stroke();
          ctx.textAlign = "left";
          ctx.textBaseline = "alphabetic";
          ctx.fillStyle = "#e9e8f3";
          ctx.fillText(l1, x + 11, y + 16);
          ctx.fillStyle = REACT_COLOR[react];
          ctx.beginPath();
          ctx.arc(x + 14, y + 27, 3, 0, Math.PI * 2);
          ctx.fill();
          ctx.font = "500 10.5px ui-monospace, monospace";
          ctx.fillText(react, x + 22, y + 30.5);
        }
        ctx.globalAlpha = 1;
      }
    };

    const loop = (now: number) => {
      if (!last) last = now;
      const dt = Math.min(64, now - last);
      last = now;
      rot += 0.00012 * dt * speed;
      if (now > nextLink) {
        spawn(now);
        nextLink = now + 750 + Math.random() * 600;
      }
      draw(now);
      if (visible) raf = requestAnimationFrame(loop);
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(box);
    if (reduced) {
      const now = 5000;
      for (let k = 0; k < 4; k++) spawn(now - k * 300);
      draw(now);
      return () => ro.disconnect();
    }
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      cancelAnimationFrame(raf);
      if (visible) {
        last = 0;
        raf = requestAnimationFrame(loop);
      }
    });
    io.observe(box);
    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
      ro.disconnect();
    };
  }, [dots, people, speed, cards]);

  return (
    <div ref={wrap} className={`${/\b(absolute|fixed)\b/.test(className) ? "" : "relative "}${className}`} aria-hidden="true">
      <canvas ref={cvs} className="absolute inset-0" />
      {label ? <span className="absolute bottom-2 left-1/2 -translate-x-1/2 rounded border border-line px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-[0.08em] text-faint">{label}</span> : null}
    </div>
  );
}
