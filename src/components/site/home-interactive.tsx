"use client";
import { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { PersonaSwarm, type SwarmCounts } from "@/components/persona-swarm";

/* All numbers on the website are SAMPLE data for illustration, and every widget says so. */

const reduced = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/* ---------- Hero: pick an ad, watch 400 shoppers react ---------- */

const ADS = [
  { key: "a", tag: "Reel", title: "Free gift with first order", lang: "Hinglish", bg: "from-[#ff8a5b] to-[#ff3d77]", stop: 41, click: 12, buy: 5.2, verdict: "Winner", tone: "text-[#b6f36a]" },
  { key: "b", tag: "Static", title: "Flat 20% off today", lang: "Hindi", bg: "from-[#3ddcff] to-[#6d5ae6]", stop: 33, click: 8, buy: 3.1, verdict: "Runner-up", tone: "text-[#3ddcff]" },
  { key: "c", tag: "Carousel", title: "Crafted with premium oats", lang: "English", bg: "from-[#c9b6ff] to-[#7b68f5]", stop: 22, click: 4, buy: 1.4, verdict: "Skip", tone: "text-[#ff8a8a]" },
];
const TOTAL = 400;

function Count({ value, suffix = "" }: { value: number; suffix?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const last = useRef(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const o = { v: last.current };
    const decimals = value % 1 ? 1 : 0;
    const t = gsap.to(o, { v: value, duration: reduced() ? 0 : 1.6, ease: "power2.out", onUpdate: () => (el.textContent = o.v.toFixed(decimals) + suffix) });
    last.current = value;
    return () => {
      t.kill();
    };
  }, [value, suffix]);
  return <span ref={ref}>0{suffix}</span>;
}

export function HeroDemo() {
  const [active, setActive] = useState(0);
  const [counts, setCounts] = useState<SwarmCounts>({ total: TOTAL, seen: 0, stopped: 0, clicked: 0, wouldBuy: 0 });
  const [auto, setAuto] = useState(true);
  const ad = ADS[active];

  // Run the "simulation": everyone sees the ad, then reactions fill in.
  useEffect(() => {
    const target = { seen: TOTAL, stopped: (ad.stop / 100) * TOTAL, clicked: (ad.click / 100) * TOTAL, wouldBuy: (ad.buy / 100) * TOTAL };
    setCounts({ total: TOTAL, seen: 0, stopped: 0, clicked: 0, wouldBuy: 0 });
    const t = setTimeout(() => setCounts({ total: TOTAL, ...target }), 350);
    return () => clearTimeout(t);
  }, [ad]);

  useEffect(() => {
    if (!auto) return;
    const t = setInterval(() => setActive((a) => (a + 1) % ADS.length), 5200);
    return () => clearInterval(t);
  }, [auto]);

  return (
    <div data-theme="dark" className="relative overflow-hidden rounded-[28px] border border-line bg-[#07080c] p-4 text-fg shadow-[0_40px_120px_-40px_rgba(90,70,220,0.7)] sm:p-5">
      <div className="pointer-events-none absolute -left-24 -top-10 h-80 w-80 rounded-full bg-[radial-gradient(circle,rgba(139,123,255,0.4),transparent_65%)] blur-2xl" />
      <div className="pointer-events-none absolute -bottom-24 -right-10 h-80 w-80 rounded-full bg-[radial-gradient(circle,rgba(61,220,255,0.25),transparent_65%)] blur-2xl" />

      <div className="relative flex items-center justify-between text-[12px] text-faint">
        <span className="flex items-center gap-2">
          <span className="h-2 w-2 animate-pulse rounded-full bg-[#b6f36a]" /> Live simulation · {TOTAL} shoppers
        </span>
        <span className="rounded-full border border-line px-2 py-0.5">Sample</span>
      </div>

      <div className="relative mt-3 grid gap-4 sm:grid-cols-[1fr_150px]">
        <div className="relative mx-auto aspect-square w-full max-w-[300px]">
          <PersonaSwarm counts={counts} className="absolute inset-0" />
        </div>
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-1">
          {[
            ["Stopped", ad.stop, "var(--s-stop)"],
            ["Clicked", ad.click, "var(--s-click)"],
            ["Would buy", ad.buy, "var(--s-buy)"],
          ].map(([l, v, c]) => (
            <div key={l as string} className="rounded-2xl border border-line bg-white/[0.04] px-3 py-2.5">
              <div className="flex items-center gap-1.5 text-[11px] text-faint">
                <span className="h-1.5 w-1.5 rounded-full" style={{ background: c as string }} />
                {l}
              </div>
              <div className="mt-0.5 font-mono text-[22px] font-semibold tracking-tight">
                <Count value={v as number} suffix="%" />
              </div>
            </div>
          ))}
          <div className={`rounded-2xl border border-line bg-white/[0.04] px-3 py-2.5 text-center text-[13px] font-semibold ${ad.tone}`}>{ad.verdict}</div>
        </div>
      </div>

      <div className="relative mt-4 grid grid-cols-3 gap-2">
        {ADS.map((a, i) => (
          <button
            key={a.key}
            onClick={() => {
              setAuto(false);
              setActive(i);
            }}
            className={`group overflow-hidden rounded-2xl border text-left transition ${i === active ? "border-[#9c8cff] ring-2 ring-[#9c8cff]/40" : "border-line opacity-70 hover:opacity-100"}`}
          >
            <div className={`relative h-16 bg-gradient-to-br ${a.bg} p-2`}>
              <span className="rounded-md bg-black/30 px-1.5 py-0.5 text-[10px] font-medium text-[#fff]">{a.tag}</span>
              <span className="absolute bottom-1.5 right-2 text-[10px] text-[#ffffffcc]">{a.lang}</span>
            </div>
            <div className="px-2 py-1.5 text-[11px] leading-tight">{a.title}</div>
          </button>
        ))}
      </div>
      <p className="relative mt-2 text-center text-[11px] text-faint">Tap an ad to test it</p>
    </div>
  );
}

/* ---------- Data sources marquee ---------- */

const SOURCES = ["Census of India", "PLFS labour survey", "PRICE income data", "IAMAI internet users", "Meta India ad audience", "RBI inflation", "Udyam businesses", "HRA city tiers"];

export function SourceMarquee() {
  const row = [...SOURCES, ...SOURCES];
  return (
    <div className="relative overflow-hidden py-2 [mask-image:linear-gradient(90deg,transparent,black_12%,black_88%,transparent)]">
      <div className="flex w-max animate-[marquee_38s_linear_infinite] gap-3 motion-reduce:animate-none">
        {row.map((s, i) => (
          <span key={i} className="whitespace-nowrap rounded-full border border-line bg-panel px-4 py-2 text-[13px] text-muted">
            {s}
          </span>
        ))}
      </div>
    </div>
  );
}

/* ---------- How it works: auto-playing steps with a visual for each ---------- */

const STEPS = [
  { t: "Pick your buyer", icon: "◎" },
  { t: "Drop in your ads", icon: "▣" },
  { t: "Shoppers react", icon: "✦" },
  { t: "Launch the winner", icon: "▲" },
];

function StepVisual({ i }: { i: number }) {
  if (i === 0)
    return (
      <div className="flex flex-wrap gap-2">
        {["Women", "25–34", "Tier 2", "₹30K+/mo", "Salaried", "Indore", "Lucknow", "Jaipur"].map((c, k) => (
          <span key={c} data-pop className="rounded-full border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-[14px] font-medium text-violet-ink" style={{ animationDelay: `${k * 60}ms` }}>
            {c}
          </span>
        ))}
      </div>
    );
  if (i === 1)
    return (
      <div className="grid grid-cols-3 gap-3">
        {ADS.map((a) => (
          <div key={a.key} data-pop className="overflow-hidden rounded-2xl border border-line bg-panel">
            <div className={`h-24 bg-gradient-to-br ${a.bg}`} />
            <div className="p-2.5 text-[12px] font-medium">{a.title}</div>
          </div>
        ))}
      </div>
    );
  if (i === 2)
    return (
      <div className="grid grid-cols-[120px_1fr] items-center gap-5">
        <div className="relative aspect-square">
          <PersonaSwarm ambient size={140} className="absolute inset-0" />
        </div>
        <div className="flex flex-col gap-2 text-[13px]">
          {["“Stopped, the gift got me.”", "“₹349 is fine if COD.”", "“Too English for me.”"].map((q) => (
            <span key={q} data-pop className="rounded-2xl rounded-bl-sm border border-line bg-panel px-3 py-2 text-muted">
              {q}
            </span>
          ))}
        </div>
      </div>
    );
  return (
    <div className="flex flex-col gap-2.5">
      {ADS.map((a, k) => (
        <div key={a.key} data-pop className="flex items-center gap-3">
          <span className="w-6 font-mono text-[13px] text-faint">#{k + 1}</span>
          <div className="h-3 flex-1 overflow-hidden rounded-full bg-stone-100">
            <div className={`h-full rounded-full bg-gradient-to-r ${a.bg}`} style={{ width: `${[92, 64, 28][k]}%` }} />
          </div>
          <span className={`w-20 text-right text-[12px] font-semibold ${["text-lime-ink", "text-cyan-ink", "text-red-600"][k]}`}>{["Launch", "Maybe", "Skip"][k]}</span>
        </div>
      ))}
    </div>
  );
}

export function StepsShowcase() {
  const [i, setI] = useState(0);
  const [auto, setAuto] = useState(true);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!auto) return;
    const t = setInterval(() => setI((x) => (x + 1) % STEPS.length), 3800);
    return () => clearInterval(t);
  }, [auto]);
  useEffect(() => {
    if (!box.current || reduced()) return;
    gsap.fromTo(box.current.querySelectorAll("[data-pop]"), { y: 14, opacity: 0, scale: 0.96 }, { y: 0, opacity: 1, scale: 1, duration: 0.5, stagger: 0.05, ease: "back.out(1.6)" });
  }, [i]);
  return (
    <div className="grid gap-4 lg:grid-cols-[320px_1fr]">
      <div className="flex flex-row gap-2 overflow-x-auto lg:flex-col">
        {STEPS.map((s, k) => (
          <button
            key={s.t}
            onClick={() => {
              setAuto(false);
              setI(k);
            }}
            className={`relative flex min-w-[170px] items-center gap-3 overflow-hidden rounded-2xl border px-4 py-4 text-left transition ${k === i ? "glass border-indigo-200" : "border-line hover:bg-stone-50"}`}
          >
            <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl text-[18px] ${k === i ? "btn-primary" : "bg-stone-100 text-faint"}`}>{s.icon}</span>
            <span>
              <span className="block font-mono text-[11px] text-faint">0{k + 1}</span>
              <span className="text-[15px] font-semibold">{s.t}</span>
            </span>
            {k === i && auto ? <span className="absolute bottom-0 left-0 h-0.5 animate-[grow_3.8s_linear] bg-gradient-to-r from-[#7b68f5] to-[#0ea5c6]" /> : null}
          </button>
        ))}
      </div>
      <div ref={box} className="glass flex min-h-[260px] items-center rounded-3xl p-6 sm:p-8">
        <div className="w-full">
          <StepVisual i={i} />
        </div>
      </div>
    </div>
  );
}

/* ---------- Meet the shoppers: filter by where they live ---------- */

const PEOPLE = [
  { n: "Ananya", age: 27, city: "Bengaluru", tier: "Metro", job: "Salaried", inc: "₹85K", note: "Pays prepaid, hates spam" },
  { n: "Rohit", age: 31, city: "Mumbai", tier: "Metro", job: "Salaried", inc: "₹1.1L", note: "Buys on reviews" },
  { n: "Sneha", age: 24, city: "Indore", tier: "Tier 2", job: "Salaried", inc: "₹38K", note: "Waits for a sale" },
  { n: "Imran", age: 29, city: "Lucknow", tier: "Tier 2", job: "Own business", inc: "₹52K", note: "Trusts face-to-camera" },
  { n: "Kavya", age: 34, city: "Hubballi", tier: "Tier 3", job: "Salaried", inc: "₹31K", note: "Prefers Kannada ads" },
  { n: "Manoj", age: 26, city: "Bhilwara", tier: "Tier 3", job: "Own business", inc: "₹27K", note: "COD only" },
  { n: "Pooja", age: 22, city: "Village near Nashik", tier: "Village", job: "Student", inc: "₹18K", note: "Shops via Instagram" },
  { n: "Ravi", age: 38, city: "Village near Patna", tier: "Village", job: "Daily wage", inc: "₹15K", note: "₹ price decides it" },
];
const TIERS = ["All", "Metro", "Tier 2", "Tier 3", "Village"];
const GRADS = ["from-[#7b68f5] to-[#3ddcff]", "from-[#ff8a5b] to-[#ff3d77]", "from-[#65a30d] to-[#3ddcff]", "from-[#c9b6ff] to-[#ff8a5b]"];

export function ShopperExplorer() {
  const [tier, setTier] = useState("All");
  const grid = useRef<HTMLDivElement>(null);
  const list = tier === "All" ? PEOPLE : PEOPLE.filter((p) => p.tier === tier);
  useEffect(() => {
    if (!grid.current || reduced()) return;
    gsap.fromTo(grid.current.children, { y: 16, opacity: 0, rotate: -1 }, { y: 0, opacity: 1, rotate: 0, duration: 0.45, stagger: 0.04, ease: "power3.out" });
  }, [tier]);
  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        {TIERS.map((t) => (
          <button key={t} onClick={() => setTier(t)} className={`rounded-full px-4 py-2 text-[14px] font-medium transition ${t === tier ? "btn-primary" : "border border-line bg-panel hover:bg-stone-100"}`}>
            {t}
          </button>
        ))}
        <span className="ml-auto rounded-full border border-line px-2.5 py-1 text-[11px] text-faint">Sample shoppers</span>
      </div>
      <div ref={grid} className="mt-5 grid grid-cols-2 gap-3 md:grid-cols-4">
        {list.map((p, k) => (
          <div key={p.n} className="glass lift rounded-2xl p-4">
            <div className="flex items-center gap-3">
              <span className={`grid h-11 w-11 place-items-center rounded-full bg-gradient-to-br ${GRADS[k % GRADS.length]} text-[15px] font-semibold text-[#fff]`}>{p.n[0]}</span>
              <div className="min-w-0">
                <div className="text-[15px] font-semibold">
                  {p.n}, {p.age}
                </div>
                <div className="truncate text-[12px] text-faint">{p.city}</div>
              </div>
            </div>
            <div className="mt-3 flex flex-wrap gap-1.5 text-[11px]">
              <span className="rounded-full bg-stone-100 px-2 py-0.5">{p.tier}</span>
              <span className="rounded-full bg-stone-100 px-2 py-0.5">{p.job}</span>
              <span className="rounded-full bg-stone-100 px-2 py-0.5">{p.inc}/mo</span>
            </div>
            <p className="mt-2.5 text-[12px] text-muted">{p.note}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ---------- A vs B: pick what to test ---------- */

const TESTS = [
  { k: "Creative", a: "Face to camera", b: "Product only", win: "a", sa: 68, sb: 32 },
  { k: "Message", a: "Trust & reviews", b: "Lowest price", win: "a", sa: 57, sb: 43 },
  { k: "Offer", a: "20% off", b: "Free gift", win: "b", sa: 39, sb: 61 },
  { k: "Price", a: "₹299", b: "₹349", win: "a", sa: 54, sb: 46 },
  { k: "Language", a: "English", b: "Hinglish", win: "b", sa: 35, sb: 65 },
];

export function ABTester() {
  const [i, setI] = useState(2);
  const t = TESTS[i];
  const bars = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!bars.current || reduced()) return;
    gsap.fromTo(bars.current.querySelectorAll("[data-bar]"), { scaleX: 0 }, { scaleX: 1, transformOrigin: "left", duration: 0.9, ease: "power3.out", stagger: 0.1 });
  }, [i]);
  return (
    <div className="glass rounded-3xl p-5 sm:p-7">
      <div className="flex flex-wrap gap-2">
        {TESTS.map((x, k) => (
          <button key={x.k} onClick={() => setI(k)} className={`rounded-full px-4 py-2 text-[14px] font-medium transition ${k === i ? "btn-primary" : "border border-line bg-panel hover:bg-stone-100"}`}>
            {x.k}
          </button>
        ))}
        <span className="ml-auto self-center rounded-full border border-line px-2.5 py-1 text-[11px] text-faint">Sample result</span>
      </div>
      <div ref={bars} className="mt-6 grid gap-4 sm:grid-cols-2">
        {(["a", "b"] as const).map((side) => {
          const win = t.win === side;
          const share = side === "a" ? t.sa : t.sb;
          return (
            <div key={side} className={`relative rounded-2xl border p-5 transition ${win ? "border-[#65a30d] bg-[#65a30d]/[0.06]" : "border-line bg-panel"}`}>
              {win ? <span className="absolute -top-3 right-4 rounded-full bg-[#65a30d] px-3 py-1 text-[11px] font-semibold text-[#fff]">Wins</span> : null}
              <span className="font-mono text-[12px] text-faint">{side.toUpperCase()}</span>
              <div className="mt-1 text-[20px] font-semibold tracking-tight">{side === "a" ? t.a : t.b}</div>
              <div className="mt-4 h-2.5 overflow-hidden rounded-full bg-stone-100">
                <div data-bar className={`h-full rounded-full ${win ? "bg-gradient-to-r from-[#65a30d] to-[#3ddcff]" : "bg-stone-300"}`} style={{ width: `${share}%` }} />
              </div>
              <div className="mt-2 text-[13px] text-muted">
                <b className="text-fg">{share}%</b> of shoppers preferred it
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ---------- Predict → Measure → Learn loop ---------- */

export function LearnLoop() {
  const labels = [
    { t: "Predict", d: "before launch", x: 50, y: 6 },
    { t: "Measure", d: "real Meta results", x: 90, y: 74 },
    { t: "Learn", d: "sharper next time", x: 10, y: 74 },
  ];
  return (
    <div className="relative mx-auto aspect-square w-full max-w-[380px]">
      <svg viewBox="0 0 200 200" className="absolute inset-0 h-full w-full">
        <defs>
          <linearGradient id="loopg" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#7b68f5" />
            <stop offset="0.5" stopColor="#0ea5c6" />
            <stop offset="1" stopColor="#65a30d" />
          </linearGradient>
        </defs>
        <circle cx="100" cy="100" r="70" fill="none" stroke="var(--c-line-strong)" strokeWidth="1" strokeDasharray="3 5" />
        <circle cx="100" cy="100" r="70" fill="none" stroke="url(#loopg)" strokeWidth="3" strokeLinecap="round" strokeDasharray="110 330" className="origin-center animate-[spin_6s_linear_infinite] motion-reduce:animate-none" style={{ transformBox: "fill-box" }} />
        <text x="100" y="96" textAnchor="middle" className="fill-[var(--c-fg)]" style={{ font: "600 13px var(--font-sans)" }}>
          Accuracy
        </text>
        <text x="100" y="112" textAnchor="middle" className="fill-[var(--c-faint)]" style={{ font: "10px var(--font-sans)" }}>
          logged on every ad
        </text>
      </svg>
      {labels.map((l) => (
        <div key={l.t} className="glass absolute -translate-x-1/2 rounded-2xl px-4 py-2.5 text-center" style={{ left: `${l.x}%`, top: `${l.y}%` }}>
          <div className="text-[15px] font-semibold">{l.t}</div>
          <div className="text-[11px] text-faint">{l.d}</div>
        </div>
      ))}
    </div>
  );
}

