"use client";
import { useEffect, useRef } from "react";

/**
 * Brand trail: the cursor leaves a short-lived network of people (nodes + connecting lines) as it moves
 * or the page scrolls. Desktop pointers only; off for touch and reduced motion. Never blocks clicks.
 */
const LIFE = 1500;
const LINK = 130;
const COLORS = ["#8b7bff", "#3ddcff", "#b6f36a"];

type N = { x: number; y: number; t: number; c: string; person: boolean };

export function CursorNetwork() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (window.matchMedia("(pointer: coarse), (prefers-reduced-motion: reduce)").matches) return;
    const canvas = ref.current!;
    const ctx = canvas.getContext("2d")!;
    let W = 0,
      H = 0,
      raf = 0,
      count = 0;
    let nodes: N[] = [];
    let mx = -1,
      my = -1,
      lx = -999,
      ly = -999,
      lastScroll = window.scrollY;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = window.innerWidth;
      H = window.innerHeight;
      canvas.width = W * dpr;
      canvas.height = H * dpr;
      canvas.style.width = W + "px";
      canvas.style.height = H + "px";
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    const add = (x: number, y: number) => {
      count++;
      nodes.push({ x: x + (Math.random() - 0.5) * 14, y: y + (Math.random() - 0.5) * 14, t: performance.now(), c: COLORS[count % 3], person: count % 5 === 0 });
      if (nodes.length > 70) nodes.shift();
      lx = x;
      ly = y;
    };
    const onMove = (e: PointerEvent) => {
      mx = e.clientX;
      my = e.clientY;
      if (Math.hypot(mx - lx, my - ly) > 26) add(mx, my);
      kick();
    };
    const onScroll = () => {
      const dy = window.scrollY - lastScroll;
      lastScroll = window.scrollY;
      for (const n of nodes) n.y -= dy; // nodes stay pinned to the page
      if (mx >= 0 && Math.abs(dy) > 0) add(mx, my);
      kick();
    };
    const draw = () => {
      const now = performance.now();
      nodes = nodes.filter((n) => now - n.t < LIFE);
      ctx.clearRect(0, 0, W, H);
      for (let i = 0; i < nodes.length; i++) {
        const a = nodes[i];
        const fa = 1 - (now - a.t) / LIFE;
        for (let j = i + 1; j < nodes.length; j++) {
          const b = nodes[j];
          const d = Math.hypot(a.x - b.x, a.y - b.y);
          if (d > LINK) continue;
          const fb = 1 - (now - b.t) / LIFE;
          ctx.globalAlpha = Math.min(fa, fb) * (1 - d / LINK) * 0.55;
          ctx.strokeStyle = b.c;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
        }
      }
      for (const n of nodes) {
        const f = 1 - (now - n.t) / LIFE;
        ctx.globalAlpha = f * 0.9;
        if (n.person) {
          ctx.fillStyle = "#0b0c13";
          ctx.strokeStyle = n.c;
          ctx.lineWidth = 1.3;
          ctx.beginPath();
          ctx.arc(n.x, n.y, 5, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        } else {
          ctx.fillStyle = n.c;
          ctx.beginPath();
          ctx.arc(n.x, n.y, 1.8, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
      raf = nodes.length ? requestAnimationFrame(draw) : 0;
    };
    const kick = () => {
      if (!raf) raf = requestAnimationFrame(draw);
    };
    resize();
    window.addEventListener("resize", resize);
    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("scroll", onScroll);
    };
  }, []);
  return <canvas ref={ref} className="pointer-events-none fixed inset-0 z-30" aria-hidden="true" />;
}
