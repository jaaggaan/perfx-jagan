"use client";
import Link from "next/link";
import { useEffect, useRef } from "react";
import gsap from "gsap";
import { PersonaSwarm } from "@/components/persona-swarm";

/**
 * Home hero: the "simulation stage" with the persona swarm reacting on loop (Stitch theme: white card, soft glows).
 */
export function HomeHero({ brand, people, canRun, live }: { brand: string; people: number; canRun: boolean; live?: { id: string; name: string; pct: number } | null }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const ctx = gsap.context(() => {
      gsap.from("[data-rise]", { y: 18, opacity: 0, duration: 0.8, ease: "power3.out", stagger: 0.08 });
      gsap.to("[data-orb]", { x: "random(-40, 40)", y: "random(-30, 30)", duration: 6, ease: "sine.inOut", repeat: -1, yoyo: true, stagger: 1.5 });
    }, el);
    return () => ctx.revert();
  }, []);

  return (
    <section ref={ref} className="relative overflow-hidden rounded-xl border border-line-strong bg-white text-fg">
      <div data-orb className="pointer-events-none absolute -left-24 top-10 h-80 w-80 rounded-full bg-[radial-gradient(circle,rgba(1,74,229,0.12),transparent_65%)] blur-2xl" aria-hidden="true" />
      <div data-orb className="pointer-events-none absolute -right-10 -top-20 h-96 w-96 rounded-full bg-[radial-gradient(circle,rgba(0,107,95,0.10),transparent_65%)] blur-2xl" aria-hidden="true" />
      <div data-orb className="pointer-events-none absolute bottom-[-120px] right-1/3 h-72 w-72 rounded-full bg-[radial-gradient(circle,rgba(168,57,0,0.06),transparent_65%)] blur-2xl" aria-hidden="true" />

      <div className="relative grid min-h-[360px] items-center gap-6 p-8 lg:grid-cols-[1.05fr_1fr] lg:p-10">
        <div className="flex flex-col gap-5">
          <span data-rise className="eyebrow">
            {brand} · simulated Indian audience
          </span>
          <h2 data-rise className="max-w-xl font-display text-4xl font-bold leading-[1.08] tracking-[-0.5px] md:text-[44px]">
            Know which ad wins <span className="text-indigo-600">before you spend.</span>
          </h2>
          <p data-rise className="max-w-lg text-base leading-relaxed text-muted">
            {people ? `${people.toLocaleString("en-IN")} simulated shoppers` : "Simulated shoppers"} scroll a real-looking feed, stop, watch, click and tell you why. You get a ranked report in minutes.
          </p>
          <div data-rise className="flex flex-wrap gap-3">
            {canRun ? (
              <Link href="/simulations/new" className="btn-primary inline-flex h-11 items-center rounded-lg px-5 text-sm font-semibold">
                Test new ads
              </Link>
            ) : null}
            {live ? (
              <Link href={`/simulations/${live.id}`} className="inline-flex h-11 items-center gap-2 rounded-lg border border-line-strong bg-white px-5 text-sm font-semibold hover:bg-stone-100">
                <span className="h-2 w-2 animate-pulse rounded-full bg-indigo-600" aria-hidden="true" />
                Watch “{live.name}” · {live.pct}%
              </Link>
            ) : (
              <Link href="/discovery" className="inline-flex h-11 items-center rounded-lg border border-line-strong bg-white px-5 text-sm font-semibold hover:bg-stone-100">
                See who you sell to
              </Link>
            )}
          </div>
          <div data-rise className="flex flex-wrap gap-4 text-xs text-muted">
            {[
              ["var(--s-stop)", "Stopped scrolling"],
              ["var(--s-click)", "Clicked"],
              ["var(--s-buy)", "Would buy"],
            ].map(([c, l]) => (
              <span key={l} className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full" style={{ background: c }} aria-hidden="true" />
                {l}
              </span>
            ))}
          </div>
        </div>
        <div className="relative h-[320px] lg:h-[340px]">
          <PersonaSwarm ambient size={420} className="absolute inset-0" />
        </div>
      </div>
    </section>
  );
}
