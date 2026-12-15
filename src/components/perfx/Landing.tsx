"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useInView, useMotionTemplate, useScroll, useSpring, useTransform } from "framer-motion";
import ScrambleIn from "./ScrambleIn";
import ScrambleText from "./ScrambleText";
import SynapseXLogo from "./SynapseXLogo";
import SquashHamburger from "./SquashHamburger";
import { CTA_PLATE, CTA_VIDEO, VIDEO } from "./videos";

const EASE = [0.215, 0.61, 0.355, 1.0] as const;
const FONT = { fontFamily: '"Space Mono", monospace' };
const CINEMATIC_TEXT = "Synthetic Indian consumers, built from India's own data. Every simulated buyer reacts to your ad with a stated reason. Scores come with honest confidence bands. Then the ranking is checked against real Meta results, and the model learns from every miss.";
const SITE = "https://perfx.digimuse.in"; // links to the live PerfX pages (the demo has none of its own)

// PerfX copy (from the public site)
const STAGES = [
  { k: "01", t: "Data layer", sub: "India's public record" },
  { k: "02", t: "Population builder", sub: "Synthetic Indian buyers" },
  { k: "03", t: "Simulation", sub: "Agents meet your ads" },
  { k: "04", t: "Calibration", sub: "Learning from live pilots" },
  { k: "05", t: "Decision", sub: "What to fund" },
];
const SPECS: [string, string][] = [
  ["8", "public India datasets"],
  ["48", "attributes per agent"],
  ["400", "agents per test"],
  ["1:1", "agent per model call"],
];
const TRUST: [string, string][] = [
  ["DPDP-aligned", "Consent recorded per brand"],
  ["Encrypted", "In transit and at rest"],
  ["Isolated", "Workspaces walled off in the database"],
  ["Yours", "Never sold, never used to train public models"],
];
const ACCURACY = ["Logged before launch, with confidence", "Compared with real Meta results", "Misses recalibrate the model"];
// Sample output only (labelled as such on the page)
const SEGMENTS = [
  { label: "All buyers", rows: [["Reel · free gift", 1.9, 2.6, "High"], ["Static · 20% off", 1.4, 2.0, "Med"], ["Reel · founder", 1.1, 1.7, "Med"], ["Carousel · premium", 0.6, 1.1, "High"]] },
  { label: "Tier 2 · women 25–34", rows: [["Reel · free gift", 2.4, 3.3, "High"], ["Static · 20% off", 1.6, 2.3, "Med"], ["Carousel · premium", 0.5, 0.9, "Med"], ["Reel · founder", 0.4, 0.9, "Low"]] },
  { label: "Metro · men 18–34", rows: [["Reel · founder", 1.8, 2.5, "Med"], ["Carousel · premium", 1.3, 1.9, "Med"], ["Reel · free gift", 1.2, 1.7, "High"], ["Static · 20% off", 0.7, 1.2, "High"]] },
] as const;

const LOGOS: [string, string][] = [
  ["Amazon", "amazon.webp"], ["Godrej", "godrej.webp"], ["Schneider Electric", "schneider-electric.webp"], ["Emaar", "emaar.webp"],
  ["MuscleBlaze", "muscleblaze.webp"], ["Sattva", "sattva.png"], ["Rapido", "rapido.webp"], ["Casagrand", "casagrand.webp"],
  ["City Centre", "city-centre.webp"], ["Migrate World", "migrate-world.webp"], ["The Haus", "the-haus.webp"], ["Sneha Fresh Chicken", "sneha.webp"],
  ["DLF", "dlf.webp"], ["Purplle", "purplle.svg"], ["Wint Wealth", "wint-wealth.svg"], ["Renee", "renee.webp"],
  ["BlazeMaster", "blazemaster.webp"], ["Umego", "umego.webp"], ["Wellme Pipes", "wellme-pipes.webp"], ["Soulbite", "soulbite.webp"],
  ["Wellness Chaupaal", "wellness-chaupaal.webp"], ["AMS BridgeBlue", "ams-bridgeblue.webp"],
];

function useIsMobile() {
  const [mobile, setMobile] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 639px)");
    const on = () => setMobile(mq.matches);
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return mobile;
}

export default function PerfxLanding() {
  const [entranceComplete, setEntranceComplete] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setEntranceComplete(true), 800);
    return () => clearTimeout(t);
  }, []);

  return (
    <div className="v2-root min-h-screen bg-black text-white" style={{ ...FONT, WebkitFontSmoothing: "antialiased" }}>
      <style>{`.v2-root, .v2-root * { font-family: "Space Mono", monospace; }`}</style>
      <Hero entranceComplete={entranceComplete} />
      <CinematicText />
      <Metrics />
      <Stages />
      <StarBand>
        <BackedBy />
        <Accuracy />
        <Segments />
        <Trust />
      </StarBand>
      <GiraffeEnd />
      <FinalCta />
    </div>
  );
}

/* ---------- Navbar ---------- */

function Navbar({ entranceComplete }: { entranceComplete: boolean }) {
  const mobile = useIsMobile();
  const [menuOpen, setMenuOpen] = useState(false);
  const [hover, setHover] = useState<string | null>(null);
  const pillH = mobile ? "h-9" : "h-12";
  const radius = mobile ? "rounded-[10px]" : "rounded-[14px]";
  const closedW = mobile ? 36 : 48;
  const openW = mobile ? "100%" : 290;

  return (
    <motion.nav className="fixed inset-x-0 top-0 z-50 h-20" initial={{ opacity: 0 }} animate={{ opacity: entranceComplete ? 1 : 0 }} transition={{ duration: 0.8 }}>
      <div className="flex h-full items-center justify-between gap-2 px-4 sm:px-6 md:px-8">
        <div className="flex items-center gap-2">
          <motion.div
            className={`${pillH} ${radius} flex items-center gap-2 overflow-hidden bg-white/15 backdrop-blur-md ${mobile ? "px-3.5 text-[13px]" : "px-5"}`}
            animate={{ width: mobile && menuOpen ? 0 : "auto", opacity: mobile && menuOpen ? 0 : 1 }}
            transition={{ type: "spring", stiffness: 350, damping: 28 }}
          >
            <a href="/" className="flex items-center gap-2 whitespace-nowrap">
              <SynapseXLogo size={mobile ? 14 : 18} />
              <span className={`font-medium tracking-tight ${mobile ? "text-[13px]" : "text-[16px]"}`}>PerfX</span>
            </a>
          </motion.div>
          <motion.div className={`${pillH} ${radius} flex items-center overflow-hidden bg-white/15 backdrop-blur-md`} animate={{ width: menuOpen ? openW : closedW }} transition={{ type: "spring", stiffness: 350, damping: 28 }}>
            <button aria-label="Toggle menu" onClick={() => setMenuOpen((v) => !v)} className={`flex shrink-0 items-center justify-center ${menuOpen ? `${mobile ? "h-7 w-7" : "h-9 w-9"} ml-1.5 rounded-[11px] bg-white/10 hover:bg-white/20` : `${mobile ? "h-9 w-9" : "h-12 w-12"} rounded-[14px]`}`}>
              <SquashHamburger open={menuOpen} mobile={mobile} />
            </button>
            <AnimatePresence>
              {menuOpen && (
                <motion.div className="flex items-center gap-5 pr-4" initial={{ opacity: 0, x: 15 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 15 }} transition={{ duration: 0.3 }}>
                  <NavLink label="About" href={`${SITE}/about`} mobile={mobile} hovered={hover === "about"} onHover={(h) => setHover(h ? "about" : null)} />
                  <NavLink label="Pricing" href={`${SITE}/pricing`} mobile={mobile} hovered={hover === "pricing"} onHover={(h) => setHover(h ? "pricing" : null)} />
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        </div>

      </div>
    </motion.nav>
  );
}

function NavLink({ label, href, mobile, hovered, onHover }: { label: string; href: string; mobile: boolean; hovered: boolean; onHover: (h: boolean) => void }) {
  return (
    <a href={href} onMouseEnter={() => onHover(true)} onMouseLeave={() => onHover(false)} className={`whitespace-nowrap font-normal text-white/85 hover:text-white ${mobile ? "text-[13px]" : "text-[16px]"}`}>
      <ScrambleText text={label} isHovered={hovered} />
    </a>
  );
}

/* ---------- Hero ---------- */

function Hero({ entranceComplete }: { entranceComplete: boolean }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const lastX = useRef<number | null>(null);
  const pending = useRef<number | null>(null);
  const seeking = useRef(false);
  const [headed, setHeaded] = useState({ a: false, b: false });

  useEffect(() => {
    const t = [
      setTimeout(() => setHeaded((h) => ({ ...h, a: true })), 200),
      setTimeout(() => setHeaded((h) => ({ ...h, b: true })), 500),
    ];
    return () => t.forEach(clearTimeout);
  }, []);

  // Mouse scrub: horizontal movement moves the timeline (sensitivity 0.8); seeks chain on "seeked"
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
  const onMouseMove = (e: React.MouseEvent) => {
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
    <section className="relative h-screen h-[100dvh] w-full overflow-hidden" onMouseMove={onMouseMove} onMouseLeave={() => (lastX.current = null)}>
      <video ref={videoRef} className="absolute inset-0 h-full w-full object-cover" src={VIDEO.hero} muted playsInline preload="auto" onSeeked={onSeeked} onLoadedData={() => videoRef.current?.pause()} />
      <div className="pointer-events-none absolute inset-0 opacity-5" style={{ backgroundImage: "radial-gradient(#ffffff 1px, transparent 1px)", backgroundSize: "24px 24px" }} />
      <div className="pointer-events-none absolute inset-0 flex items-center justify-end pr-[1.5vw] uppercase">
        <span className="whitespace-nowrap opacity-50" style={{ fontFamily: '"Anton SC", sans-serif', fontSize: "clamp(120px, 30vh, 300px)", letterSpacing: "-3px", lineHeight: 1, writingMode: "vertical-rl", color: "#E6E0EE" }}>
          PERFX
        </span>
      </div>
      <motion.div className="relative z-10 flex h-full flex-col px-4 pb-8 pt-20 sm:px-6 sm:pb-12 sm:pt-24 md:px-8" initial={{ opacity: 0 }} animate={{ opacity: entranceComplete ? 1 : 0 }} transition={{ duration: 1 }}>
        <div className="flex-1" />
        <div className="flex max-w-[34vw] flex-col gap-5 min-w-[260px]">
          <span className="w-fit rounded-full border border-white/20 px-3 py-1 text-[11px] uppercase tracking-[0.12em] text-white/60">Audience simulation engine · India</span>
          <h1 className="font-light text-white text-[clamp(28px,3.6vw,72px)] leading-[0.95] tracking-[-0.03em]">
            <ScrambleIn text="Predict ads" delay={200} triggered={headed.a} />
            <br />
            <ScrambleIn text="before you spend." delay={500} triggered={headed.b} />
          </h1>
          <motion.p className="max-w-sm text-[13px] leading-relaxed text-white/60 sm:text-[15px]" initial={{ opacity: 0, y: 25 }} animate={entranceComplete ? { opacity: 1, y: 0 } : {}} transition={{ duration: 0.9, ease: EASE, delay: 0.2 }}>
            Synthetic Indian consumers, checked against real results. Test creatives and offers on your exact buyer, then fund only the winners.
          </motion.p>
          <div className="flex flex-wrap gap-3 pt-1">
            <a href={"/contact?topic=demo"} className="rounded-lg border border-white/30 px-6 py-3 text-[14px] text-white hover:bg-white/10">Book a demo →</a>
            <a href="/pricing" target="_blank" rel="noopener noreferrer" className="rounded-lg border border-white/30 px-6 py-3 text-[14px] text-white hover:bg-white/10">Pricing</a>
          </div>
        </div>
      </motion.div>
    </section>
  );
}

/* ---------- Cinematic text ---------- */

function CinematicText() {
  const ref = useRef<HTMLElement>(null);
  const inView = useInView(ref, { once: true, amount: 0.35 });
  // Shorter scroll motion than before: stiffer spring, lighter mass, text fully in by ~25% of the scroll
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "end start"] });
  const smooth = useSpring(scrollYProgress, { stiffness: 90, damping: 26, mass: 0.6 });
  const yScale = useTransform(smooth, [0, 1], [60, -120]);
  const opacity = useTransform(smooth, [0.1, 0.25], [0, 1]);
  const transform = useMotionTemplate`rotateX(24deg) translateY(${yScale}px) translateZ(15px)`;
  return (
    <section ref={ref} className="relative h-screen h-[100dvh] w-full overflow-hidden">
      <video className="absolute inset-0 h-full w-full object-cover" src={VIDEO.cinematic} autoPlay muted loop playsInline preload="auto" />
      <div className="pointer-events-none absolute inset-x-0 top-0 z-10 h-[180px]" style={{ background: "linear-gradient(to bottom, #010103, transparent)" }} />
      <div className="relative z-20 flex h-full items-center justify-center" style={{ perspective: 400 }}>
        <div className="mx-auto max-w-5xl">
          <motion.p className="select-none px-6 text-center font-normal leading-[1.35] tracking-[-0.02em] text-white text-[22px] sm:px-12 sm:text-[30px] md:text-[36px] lg:text-[42px]" style={{ transform, opacity, ...FONT }}>
            <ScrambleIn text={CINEMATIC_TEXT} delay={0} triggered={inView} speed={3} />
          </motion.p>
        </div>
      </div>
    </section>
  );
}

/* ---------- Metrics (PerfX spec strip) ---------- */

function Metrics() {
  return (
    <section id="metrics" className="relative min-h-screen w-full overflow-hidden">
      <video className="absolute inset-0 h-full w-full object-cover" src={VIDEO.metrics} autoPlay muted loop playsInline preload="auto" />
      <div className="relative z-10 mx-auto max-w-6xl px-6 pb-32 pt-32">
        <motion.p className="mb-20 text-center text-[13px] uppercase tracking-[0.2em] text-white/40 sm:text-[14px]" initial={{ opacity: 0 }} whileInView={{ opacity: 1 }} viewport={{ once: true, amount: 0.3 }} transition={{ duration: 1.2 }}>
          Built on India&apos;s data
        </motion.p>
        <div className="grid grid-cols-2 gap-x-8 gap-y-16 md:grid-cols-4">
          {SPECS.map(([v, l], i) => (
            <motion.div key={l} className="text-center" initial={{ opacity: 0, y: 30 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, amount: 0.3 }} transition={{ duration: 0.8, delay: i * 0.15 }}>
              <div className="text-[clamp(40px,8vw,80px)] font-light leading-none tracking-[-0.04em] text-white">{v}</div>
              <div className="mt-4 text-[12px] uppercase tracking-wide text-white/40 sm:text-[14px]">{l}</div>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ---------- Five stages (PerfX engine) ---------- */

function Stages() {
  return (
    <section id="how" className="relative h-screen h-[100dvh] w-full overflow-hidden">
      <video className="absolute inset-0 h-full w-full object-cover" src={VIDEO.technology} autoPlay muted loop playsInline preload="auto" />
      <div className="relative z-10 flex h-full flex-col px-8 py-12 sm:px-12 sm:py-16 md:px-16">
        <motion.h2 className="text-[clamp(36px,7vw,72px)] font-light leading-[0.95] tracking-[-0.03em] text-white" initial={{ opacity: 0, y: 40 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, amount: 0.3 }} transition={{ duration: 1.0 }}>
          Five stages from raw data
          <br />
          to a funding decision.
        </motion.h2>
        <p className="mt-6 max-w-md text-[13px] leading-relaxed text-white/50 sm:text-[15px]">Built on India&apos;s own data. Anchored to real outcomes.</p>
        <div className="flex-1" />
        <motion.div className="grid grid-cols-2 gap-8 md:grid-cols-5 md:gap-6" initial={{ opacity: 0 }} whileInView={{ opacity: 1 }} viewport={{ once: true, amount: 0.3 }} transition={{ duration: 1.0, delay: 0.3 }}>
          {STAGES.map((s, i) => (
            <motion.div key={s.k} initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, amount: 0.3 }} transition={{ duration: 0.7, delay: i * 0.1 }}>
              <div className="font-mono text-[12px] text-white/40">{s.k}</div>
              <h3 className="mb-1 mt-2 text-[14px] font-normal text-white sm:text-[16px]">{s.t}</h3>
              <p className="text-[12px] leading-relaxed text-white/40 sm:text-[14px]">{s.sub}</p>
            </motion.div>
          ))}
        </motion.div>
      </div>
    </section>
  );
}

/* ---------- Starfield band: drifting stars and a slow pink glow, runs from Backed by down to the giraffe end ---------- */

function StarBand({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative overflow-hidden">
      <style>{`
        @keyframes star-drift { from { background-position: 0 0, 0 0, 0 0, 0 0; } to { background-position: 0 -300px, 0 -420px, 0 -380px, 0 -500px; } }
        @keyframes star-glow { 0%, 100% { opacity: 0.55; transform: translateY(0); } 50% { opacity: 0.9; transform: translateY(-3%); } }
        .star-bg {
          position: absolute; inset: 0; pointer-events: none; overflow: hidden;
          background: #07040a;
          -webkit-mask-image: linear-gradient(to bottom, transparent 0%, #000 22%, #000 78%, transparent 100%);
          mask-image: linear-gradient(to bottom, transparent 0%, #000 22%, #000 78%, transparent 100%);
        }
        .star-field {
          position: absolute; inset: 0; pointer-events: none;
          background-image:
            radial-gradient(1px 1px at 20% 30%, rgba(255,255,255,.8), transparent),
            radial-gradient(1px 1px at 70% 60%, rgba(255,255,255,.6), transparent),
            radial-gradient(1.5px 1.5px at 40% 80%, rgba(255,255,255,.7), transparent),
            radial-gradient(1px 1px at 85% 20%, rgba(255,255,255,.8), transparent);
          background-size: 300px 300px, 420px 420px, 380px 380px, 500px 500px;
          animation: star-drift 60s linear infinite;
        }
        .star-glow {
          position: absolute; inset: -10%; pointer-events: none;
          background:
            radial-gradient(ellipse at 50% 0%, rgba(190,40,95,.35), transparent 60%),
            radial-gradient(ellipse at 15% 100%, rgba(120,30,85,.28), transparent 55%);
          animation: star-glow 14s ease-in-out infinite;
        }
        @media (prefers-reduced-motion: reduce) { .star-field, .star-glow { animation: none; } }
      `}</style>
      <div className="star-bg" aria-hidden="true">
        <div className="star-glow" />
        <div className="star-field" />
      </div>
      <div className="relative">{children}</div>
    </div>
  );
}

/* ---------- Backed by Digimuse (logo floater) ---------- */

function BackedBy() {
  // Two copies side by side; moving -50% loops seamlessly
  const loop = [...LOGOS, ...LOGOS];
  return (
    <section className="w-full overflow-hidden py-24">
      <div className="mx-auto mb-14 max-w-3xl px-6 text-center">
        <p className="text-[12px] uppercase tracking-[0.2em] text-white/40">Backed by</p>
        <a href="https://www.digimuse.in" target="_blank" rel="noopener noreferrer" className="mt-4 inline-block transition-opacity hover:opacity-80">
          <img src="/brand/digimuse-logo-white.svg" alt="Digimuse" width={174} height={50} className="h-10 w-auto md:h-[50px]" />
        </a>
        <p className="mt-5 text-[14px] text-white/50">Brand experience of Digimuse across 100+ brands in India and globally.</p>
      </div>
      <motion.div className="flex w-max gap-16" animate={{ x: ["0%", "-50%"] }} transition={{ duration: 40, ease: "linear", repeat: Infinity }}>
        {loop.map(([name, file], i) => (
          <img key={`${name}-${i}`} src={`/clients/${file}`} alt={i < LOGOS.length ? name : ""} aria-hidden={i >= LOGOS.length} className="h-9 w-auto shrink-0 object-contain brightness-0 invert opacity-70 md:h-11" />
        ))}
      </motion.div>
    </section>
  );
}

/* ---------- Accuracy (no video) ---------- */

function Accuracy() {
  return (
    <section className="flex min-h-screen w-full items-center justify-center px-6 py-32">
      <div className="mx-auto max-w-3xl text-center">
        <motion.div initial={{ opacity: 0, y: 30 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, amount: 0.4 }} transition={{ duration: 1.0 }}>
          <p className="mb-8 text-[13px] uppercase tracking-[0.2em] text-white/40 sm:text-[14px]">Accuracy</p>
          <h2 className="mb-10 text-[clamp(28px,6vw,56px)] font-light leading-[1.15] tracking-[-0.02em] text-white">Every prediction carries a band. Every band gets checked.</h2>
        </motion.div>
        <motion.div className="mt-10 flex flex-col items-center gap-4" initial={{ opacity: 0 }} whileInView={{ opacity: 1 }} viewport={{ once: true, amount: 0.4 }} transition={{ duration: 1.2, delay: 0.4 }}>
          {ACCURACY.map((line, i) => (
            <div key={line} className="flex h-[72px] w-full max-w-md items-center justify-between rounded-lg border border-white/10 px-6">
              <span className="text-[12px] tracking-[0.15em] text-white/30">0{i + 1}</span>
              <span className="text-[15px] font-light text-white sm:text-[17px]">{line}</span>
            </div>
          ))}
        </motion.div>
      </div>
    </section>
  );
}

/* ---------- Segments (sample output, labelled) ---------- */

function Segments() {
  const [seg, setSeg] = useState(0);
  const s = SEGMENTS[seg];
  return (
    <section id="segments" className="mx-auto max-w-4xl px-6 py-32">
      <p className="mb-4 text-center text-[13px] uppercase tracking-[0.2em] text-white/40">Audience intelligence</p>
      <h2 className="mb-10 text-center text-[clamp(28px,5vw,48px)] font-light leading-[1.15] tracking-[-0.02em]">Know which ad wins, and for whom.</h2>
      <div className="rounded-2xl border border-white/15 bg-white/5 p-5 sm:p-8">
        <div className="mb-6 flex flex-wrap gap-2">
          {SEGMENTS.map((x, k) => (
            <button key={x.label} onClick={() => setSeg(k)} className={`rounded-md border px-3 py-1.5 text-[12px] transition ${k === seg ? "border-white bg-white text-black" : "border-white/20 text-white/60 hover:text-white"}`}>
              {x.label}
            </button>
          ))}
        </div>
        <div className="flex flex-col gap-4">
          {s.rows.map(([name, lo, hi, conf]) => (
            <div key={name} className="grid grid-cols-[1fr_auto] items-center gap-3 text-[13px] sm:grid-cols-[180px_1fr_60px]">
              <span className="text-white/80">{name}</span>
              <div className="relative hidden h-2 rounded-full bg-white/10 sm:block">
                <div className="absolute h-2 rounded-full bg-white/70" style={{ left: `${(lo / 3.5) * 100}%`, width: `${((hi - lo) / 3.5) * 100}%` }} />
              </div>
              <span className="text-right text-white/50">{conf}</span>
            </div>
          ))}
        </div>
        <p className="mt-6 text-[11px] text-white/30">Sample output for illustration. Bars show predicted CTR with an 80% band.</p>
      </div>
    </section>
  );
}

/* ---------- Trust ---------- */

function Trust() {
  return (
    <section className="mx-auto max-w-6xl px-6 pb-16">
      <div className="grid grid-cols-2 overflow-hidden rounded-2xl border border-white/15 md:grid-cols-4">
        {TRUST.map(([t, d], k) => (
          <div key={t} className={`border-white/15 p-6 ${k % 2 ? "border-l" : ""} ${k > 1 ? "border-t md:border-t-0" : ""} ${k === 2 ? "md:border-l" : ""}`}>
            <div className="text-[11px] uppercase tracking-[0.12em] text-white/60">{t}</div>
            <div className="mt-2 text-[14px] text-white/40">{d}</div>
          </div>
        ))}
      </div>
    </section>
  );
}

/* ---------- End of site: giraffe video section (kept from the original ending, no buttons) ---------- */

function GiraffeEnd() {
  return (
    <section className="relative flex min-h-[60vh] flex-col items-center justify-center overflow-hidden px-6 py-24 text-center">
      <video className="absolute inset-0 h-full w-full object-cover opacity-60" src={VIDEO.footer} autoPlay muted loop playsInline preload="auto" />
      <div className="relative z-10">
        <h2 className="text-4xl font-light tracking-[-0.028em] md:text-[56px]">Fund the winners. Skip the rest.</h2>
        <p className="mt-4 text-[13px] text-white/50">Invite-only · onboarding Indian brands and agencies</p>
      </div>
    </section>
  );
}

/* ---------- Signup CTA card + footer (Vexor prompt, PerfX copy) ---------- */

function FinalCta() {
  const [ready, setReady] = useState(false);
  return (
    <section className="w-full bg-black px-[4vw] py-16 md:py-24">
      <style>{`
        @keyframes cta-rise { from { opacity: 0; transform: translateY(14px); } to { opacity: 1; transform: none; } }
        @keyframes cta-pop { from { opacity: 0; transform: scale(0.94); } to { opacity: 1; transform: none; } }
        .cta-rise { animation: cta-rise 0.9s cubic-bezier(.2,.7,.2,1) both; }
        .cta-pop { animation: cta-pop 0.8s cubic-bezier(.2,.7,.2,1) both; }
        @media (prefers-reduced-motion: reduce) { .cta-rise, .cta-pop { animation: none; } .cta-video { display: none; } }
      `}</style>
      <div
        className="relative mx-auto max-w-[1380px] overflow-hidden rounded-[20px] p-px"
        style={{ background: "linear-gradient(180deg, rgba(244,118,104,.67), rgba(244,118,104,.29))" }}
      >
        <div className="relative flex min-h-[300px] flex-col items-center justify-center overflow-hidden rounded-[19px] bg-black px-6 py-16 text-center md:min-h-[340px]">
          {/* Smoke plate, then the loop video on top of it */}
          <div className="absolute inset-0 bg-cover bg-[position:right_bottom]" style={{ backgroundImage: `url(${CTA_PLATE})` }} aria-hidden="true" />
          <video
            className={`cta-video absolute inset-0 h-full w-full object-cover object-[right_bottom] transition-opacity duration-1000 ${ready ? "opacity-80" : "opacity-0"}`}
            src={CTA_VIDEO}
            autoPlay
            muted
            loop
            playsInline
            onLoadedData={() => setReady(true)}
          />
          <div className="relative z-10 flex flex-col items-center">
            <h2 className="cta-rise text-[clamp(36px,5vw,56px)] font-light leading-[1.05] tracking-[-0.03em] text-white">Get your PerfX account</h2>
            <p className="cta-rise mt-4 max-w-xl text-[clamp(15px,1.1vw,18px)] font-light leading-[1.35] tracking-[-0.02em] text-white/80" style={{ animationDelay: "0.15s" }}>
              Invite-only for Indian brands and agencies. Test your ads on simulated buyers before a rupee goes live.
            </p>
            <div className="cta-pop mt-8 flex flex-wrap justify-center gap-3" style={{ animationDelay: "0.35s" }}>
              <a href="/login" className="rounded-full px-7 py-3 text-[15px] font-semibold text-[#1a0b08] shadow-[inset_0_1px_0_rgba(255,255,255,.45)] transition hover:-translate-y-px hover:brightness-110" style={{ background: "linear-gradient(180deg, #FF8A73, #F0605A)" }}>
                Request access
              </a>
              <a href={"/contact?topic=demo"} className="rounded-full border border-white/30 px-7 py-3 text-[15px] text-white transition hover:border-white/60 hover:bg-white/5">
                Book a demo →
              </a>
            </div>
          </div>
        </div>
      </div>

      {/* Footer under the card */}
      <footer className="cta-rise mx-auto mt-14 grid max-w-[1380px] gap-10 border-t border-white/20 pt-10 text-[14px] text-white/70 md:grid-cols-2" style={{ animationDelay: "0.5s" }}>
        <div className="flex flex-col gap-4">
          <span className="flex items-center gap-2 text-white"><SynapseXLogo size={18} /> PerfX</span>
          <p className="max-w-md leading-relaxed text-white/60">Predict which ads will win for your brand before you spend. Built on India&apos;s own data and checked against real results.</p>
        </div>
        <div className="flex flex-col gap-2 md:items-end md:text-right">
          <span className="text-white">Contact us</span>
          <a href={"/contact?topic=demo"} className="hover:text-white hover:underline">Book a technical demo</a>
          <span>Backed by Digimuse · Built in Bengaluru</span>
          <span className="mt-4 text-[12px] text-white/35">(c) 2026 PerfX. All rights reserved.</span>
        </div>
      </footer>
    </section>
  );
}
