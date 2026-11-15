"use client";
import { useEffect } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

/** Fades [data-reveal] blocks up as they scroll in. Everything is fully visible without JS or with reduced motion. */
export function Reveal() {
  useEffect(() => {
    gsap.registerPlugin(ScrollTrigger);
    const mm = gsap.matchMedia();
    mm.add("(prefers-reduced-motion: no-preference)", () => {
      gsap.from("[data-hero]", { y: 22, opacity: 0, duration: 0.9, ease: "power3.out", stagger: 0.08 });
      ScrollTrigger.batch("[data-reveal]", {
        start: "top 88%",
        once: true,
        onEnter: (els) => gsap.from(els, { y: 26, opacity: 0, duration: 0.8, ease: "power3.out", stagger: 0.08 }),
      });
    });
    return () => mm.revert();
  }, []);
  return null;
}
