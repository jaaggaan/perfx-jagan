"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import gsap from "gsap";
import { PersonaSwarm } from "@/components/persona-swarm";

/* Website visuals. Every number shown is SAMPLE output for illustration and is labelled so. */

const reduced = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function Tag({ children }: { children: React.ReactNode }) {
  return <span className="rounded border border-line px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-[0.08em] text-faint">{children}</span>;
}

/* ---------------- Hero: prediction console ---------------- */

type Row = { id: string; name: string; lo: number; hi: number; conf: "High" | "Med" | "Low" };
const SEGMENTS: { key: string; label: string; n: number; rows: Row[] }[] = [
  {
    key: "all",
    label: "All buyers",
    n: 400,
    rows: [
      { id: "V3", name: "Reel · demo · free gift · Hinglish", lo: 1.9, hi: 2.6, conf: "High" },
      { id: "V1", name: "Static · 20% off · Hindi", lo: 1.4, hi: 2.0, conf: "Med" },
      { id: "V4", name: "Reel · founder story · English", lo: 1.1, hi: 1.7, conf: "Med" },
      { id: "V2", name: "Carousel · premium · English", lo: 0.6, hi: 1.1, conf: "High" },
    ],
  },
  {
    key: "t2f",
    label: "Tier 2 · women 25–34",
    n: 120,
    rows: [
      { id: "V3", name: "Reel · demo · free gift · Hinglish", lo: 2.4, hi: 3.3, conf: "High" },
      { id: "V1", name: "Static · 20% off · Hindi", lo: 1.6, hi: 2.3, conf: "Med" },
      { id: "V2", name: "Carousel · premium · English", lo: 0.5, hi: 0.9, conf: "Med" },
      { id: "V4", name: "Reel · founder story · English", lo: 0.4, hi: 0.9, conf: "Low" },
    ],
  },
  {
    key: "metro",
    label: "Metro · men 18–34",
    n: 140,
    rows: [
      { id: "V4", name: "Reel · founder story · English", lo: 1.8, hi: 2.5, conf: "Med" },
      { id: "V2", name: "Carousel · premium · English", lo: 1.3, hi: 1.9, conf: "Med" },
      { id: "V3", name: "Reel · demo · free gift · Hinglish", lo: 1.2, hi: 1.7, conf: "High" },
      { id: "V1", name: "Static · 20% off · Hindi", lo: 0.7, hi: 1.2, conf: "High" },
    ],
  },
];
const AXIS = 3.5;

export function HeroConsole() {
  const [seg, setSeg] = useState(0);
  const body = useRef<HTMLDivElement>(null);
  const s = SEGMENTS[seg];
  useEffect(() => {
    if (!body.current || reduced()) return;
    gsap.fromTo(body.current.querySelectorAll("[data-band]"), { scaleX: 0 }, { scaleX: 1, transformOrigin: "left", duration: 0.8, ease: "power3.out", stagger: 0.06 });
    gsap.fromTo(body.current.querySelectorAll("[data-row]"), { opacity: 0, y: 6 }, { opacity: 1, y: 0, duration: 0.4, stagger: 0.05 });
  }, [seg]);
  return (
    <div className="relative overflow-hidden rounded-2xl border border-line-strong bg-[#090a10] shadow-[0_40px_120px_-40px_rgba(90,70,220,0.55)]">
      <div className="flex items-center gap-2 border-b border-line px-4 py-2.5">
        <span className="h-2.5 w-2.5 rounded-full bg-[#ff5f57]/70" />
        <span className="h-2.5 w-2.5 rounded-full bg-[#febc2e]/70" />
        <span className="h-2.5 w-2.5 rounded-full bg-[#28c840]/70" />
        <span className="ml-3 font-mono text-[11px] text-faint">perfx / prediction</span>
        <span className="ml-auto">
          <Tag>Sample output</Tag>
        </span>
      </div>

      <div className="grid gap-0 md:grid-cols-[1fr_170px]">
        <div className="p-4">
          <div className="flex flex-wrap gap-1.5">
            {SEGMENTS.map((x, k) => (
              <button key={x.key} onClick={() => setSeg(k)} className={`rounded-md border px-2.5 py-1 font-mono text-[11px] transition ${k === seg ? "border-[#7b68f5] bg-[#7b68f5]/15 text-fg" : "border-line text-faint hover:text-fg"}`}>
                {x.label}
              </button>
            ))}
          </div>

          <div className="mt-4 grid grid-cols-[28px_1fr_120px_44px] gap-x-3 border-b border-line pb-2 font-mono text-[10px] uppercase tracking-[0.08em] text-faint">
            <span>#</span>
            <span>Variant</span>
            <span>Pred. CTR · 80% band</span>
            <span className="text-right">Conf</span>
          </div>
          <div ref={body}>
            {s.rows.map((r, k) => (
              <div key={r.id + seg} data-row className="grid grid-cols-[28px_1fr_120px_44px] items-center gap-x-3 border-b border-line py-2.5 text-[12.5px]">
                <span className={`font-mono ${k === 0 ? "text-[#b6f36a]" : "text-faint"}`}>{k + 1}</span>
                <span className="truncate">
                  <span className="mr-1.5 font-mono text-faint">{r.id}</span>
                  {r.name}
                </span>
                <span className="relative h-5">
                  <span className="absolute inset-x-0 top-1/2 h-px bg-line-strong" />
                  <span data-band className={`absolute top-1/2 h-2 -translate-y-1/2 rounded-full ${k === 0 ? "bg-gradient-to-r from-[#7b68f5] to-[#3ddcff]" : "bg-[#5d6170]"}`} style={{ left: `${(r.lo / AXIS) * 100}%`, width: `${((r.hi - r.lo) / AXIS) * 100}%` }} />
                  <span className="absolute -bottom-1.5 font-mono text-[9px] text-faint" style={{ left: `${(r.lo / AXIS) * 100}%` }}>
                    {r.lo.toFixed(1)}–{r.hi.toFixed(1)}%
                  </span>
                </span>
                <span className={`text-right font-mono text-[11px] ${r.conf === "High" ? "text-[#b6f36a]" : r.conf === "Med" ? "text-[#3ddcff]" : "text-[#ff8a8a]"}`}>{r.conf}</span>
              </div>
            ))}
          </div>
          <p className="mt-3 font-mono text-[10.5px] text-faint">
            n={s.n} agents · winner beats #2 in {seg === 1 ? "91" : seg === 2 ? "74" : "86"}% of draws
          </p>
        </div>
        <div className="hidden border-l border-line p-3 md:block">
          <div className="font-mono text-[10px] uppercase tracking-[0.08em] text-faint">Population</div>
          <div className="relative mt-2 aspect-square w-full">
            <PersonaSwarm ambient size={180} className="absolute inset-0" />
          </div>
          <div className="mt-2 space-y-1 font-mono text-[10.5px] text-faint">
            <div className="flex justify-between">
              <span>tier mix</span>
              <span className="text-fg">IAMAI</span>
            </div>
            <div className="flex justify-between">
              <span>age·gender</span>
              <span className="text-fg">Meta IN</span>
            </div>
            <div className="flex justify-between">
              <span>income</span>
              <span className="text-fg">PRICE</span>
            </div>
            <div className="flex justify-between">
              <span>work</span>
              <span className="text-fg">PLFS</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ---------------- The engine: 5-stage pipeline ---------------- */

const STAGES = [
  { k: "01", t: "Data layer", sub: "India's public record", spec: ["Census of India · 105 cities", "HRA city tiers + rural", "IAMAI 2024 internet users", "PLFS work · PRICE income · RBI CPI", "Meta India ad-audience mix"] },
  { k: "02", t: "Population builder", sub: "Synthetic Indian buyers", spec: ["Hard facts sampled from real distributions", "48-attribute profile per agent", "Consistency checks on every agent", "Near-duplicates rejected (cosine > 0.93)", "Segment-balanced to the real mix"] },
  { k: "03", t: "Simulation", sub: "Agents meet your ads", spec: ["Feed exposure per agent", "Scroll · stop · click · would-buy", "Stated reason for every reaction", "Each agent judged independently", "Your exact buyer, not 'India'"] },
  { k: "04", t: "Calibration", sub: "Learning from live pilots", spec: ["Simulated scores + ad features", "Joined with real Meta results", "Per-brand and category priors", "Learns from every closed campaign"] },
  { k: "05", t: "Decision", sub: "What to fund", spec: ["Ranked variants with confidence bands", "Winner by segment", "Why it wins, why others lose", "Risk flags before spend"] },
];

export function EnginePipeline() {
  const [i, setI] = useState(0);
  const [auto, setAuto] = useState(true);
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!auto) return;
    const t = setInterval(() => setI((x) => (x + 1) % STAGES.length), 3600);
    return () => clearInterval(t);
  }, [auto]);
  useEffect(() => {
    if (!panel.current || reduced()) return;
    gsap.fromTo(panel.current.querySelectorAll("li"), { opacity: 0, x: -8 }, { opacity: 1, x: 0, duration: 0.35, stagger: 0.05 });
  }, [i]);
  const st = STAGES[i];
  return (
    <div>
      <div className="relative grid grid-cols-5 gap-2">
        <div className="pointer-events-none absolute left-[10%] right-[10%] top-[34px] h-px bg-line-strong" />
        <div className="pointer-events-none absolute left-[10%] top-[33px] h-[3px] rounded-full bg-gradient-to-r from-[#7b68f5] to-[#3ddcff] transition-all duration-700" style={{ width: `${(i / 4) * 80}%` }} />
        {STAGES.map((s, k) => (
          <button
            key={s.k}
            onClick={() => {
              setAuto(false);
              setI(k);
            }}
            className="relative z-10 flex flex-col items-center gap-2 text-center"
          >
            <span className={`grid h-[68px] w-[68px] place-items-center rounded-2xl border font-mono text-[15px] transition ${k <= i ? "border-[#7b68f5] bg-[#7b68f5]/15 text-fg shadow-[0_0_40px_-8px_rgba(123,104,245,0.8)]" : "border-line bg-panel text-faint"}`}>{s.k}</span>
            <span className={`text-[13px] font-semibold sm:text-[15px] ${k === i ? "text-fg" : "text-muted"}`}>{s.t}</span>
            <span className="hidden text-[12px] text-faint sm:block">{s.sub}</span>
          </button>
        ))}
      </div>
      <div ref={panel} className="mt-8 grid gap-6 rounded-2xl border border-line bg-panel/60 p-6 md:grid-cols-[220px_1fr]">
        <div>
          <span className="font-mono text-[11px] text-faint">stage {st.k}</span>
          <h3 className="mt-1 text-[22px] font-semibold tracking-tight">{st.t}</h3>
        </div>
        <ul className="grid gap-2 sm:grid-cols-2">
          {st.spec.map((x) => (
            <li key={x} className="flex items-start gap-2.5 font-mono text-[12.5px] text-muted">
              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-sm bg-[#3ddcff]" />
              {x}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

/* ---------------- Audience intelligence: segment × variant heatmap ---------------- */

const HM_SEG = ["Metro · M 18–24", "Metro · F 25–34", "Tier 2 · F 25–34", "Tier 2 · M 25–34", "Tier 3 · M 18–34", "Rural · M 18–34"];
const HM_VAR = ["V1 Static · 20% off", "V2 Carousel · premium", "V3 Reel · free gift", "V4 Reel · founder"];
const HM: Record<string, number[][]> = {
  Stop: [
    [34, 41, 38, 46],
    [29, 44, 47, 39],
    [36, 22, 58, 25],
    [41, 24, 49, 31],
    [45, 18, 52, 27],
    [48, 14, 44, 21],
  ],
  Click: [
    [7, 10, 9, 13],
    [6, 11, 13, 9],
    [9, 4, 17, 5],
    [10, 5, 12, 7],
    [12, 3, 13, 6],
    [13, 2, 10, 4],
  ],
  "Would buy": [
    [2.1, 3.4, 2.9, 3.8],
    [1.8, 3.9, 4.6, 2.7],
    [3.0, 1.1, 6.2, 1.2],
    [3.4, 1.4, 4.1, 1.9],
    [4.2, 0.7, 4.4, 1.5],
    [4.6, 0.4, 3.1, 0.9],
  ],
};

export function SegmentHeatmap() {
  const [metric, setMetric] = useState<keyof typeof HM>("Would buy");
  const [hover, setHover] = useState<[number, number] | null>([2, 2]);
  const data = HM[metric];
  const max = useMemo(() => Math.max(...data.flat()), [data]);
  return (
    <div className="rounded-2xl border border-line bg-panel/60 p-5">
      <div className="flex flex-wrap items-center gap-2">
        {(Object.keys(HM) as (keyof typeof HM)[]).map((m) => (
          <button key={m} onClick={() => setMetric(m)} className={`rounded-md border px-3 py-1.5 font-mono text-[12px] transition ${m === metric ? "border-[#7b68f5] bg-[#7b68f5]/15 text-fg" : "border-line text-faint hover:text-fg"}`}>
            {m} %
          </button>
        ))}
        <span className="ml-auto">
          <Tag>Sample output</Tag>
        </span>
      </div>
      <div className="mt-5 overflow-x-auto">
        <div className="grid min-w-[620px] grid-cols-[150px_repeat(4,1fr)] gap-1.5">
          <span />
          {HM_VAR.map((v) => (
            <span key={v} className="px-1 pb-1 font-mono text-[10.5px] text-faint">
              {v}
            </span>
          ))}
          {HM_SEG.map((sname, r) => (
            <div key={sname} className="contents">
              <span className="self-center font-mono text-[11.5px] text-muted">{sname}</span>
              {data[r].map((v, c) => {
                const a = v / max;
                const best = v === Math.max(...data[r]);
                const on = hover?.[0] === r && hover?.[1] === c;
                return (
                  <button
                    key={c}
                    onMouseEnter={() => setHover([r, c])}
                    onFocus={() => setHover([r, c])}
                    className={`relative h-12 rounded-md font-mono text-[12px] transition ${on ? "ring-2 ring-[#3ddcff]" : ""}`}
                    style={{ background: `rgba(123,104,245,${0.08 + a * 0.75})`, color: a > 0.55 ? "#fff" : "var(--c-muted)" }}
                  >
                    {v}
                    {best ? <span className="absolute right-1.5 top-1 h-1.5 w-1.5 rounded-full bg-[#b6f36a]" /> : null}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      </div>
      <p className="mt-4 min-h-[20px] font-mono text-[12px] text-muted">
        {hover ? (
          <>
            <span className="text-fg">{HM_VAR[hover[1]]}</span> → {HM_SEG[hover[0]]}: <span className="text-[#3ddcff]">{data[hover[0]][hover[1]]}%</span> {metric.toLowerCase()}
          </>
        ) : null}
        <span className="float-right text-faint">● best variant per segment</span>
      </p>
    </div>
  );
}

/* ---------------- Accuracy: predicted vs actual with confidence bands ---------------- */

const LEDGER = [
  { p: 1.6, lo: 1.2, hi: 2.0, a: 1.75 },
  { p: 2.3, lo: 1.8, hi: 2.8, a: 2.05 },
  { p: 0.9, lo: 0.6, hi: 1.2, a: 0.82 },
  { p: 3.1, lo: 2.5, hi: 3.7, a: 3.4 },
  { p: 1.2, lo: 0.9, hi: 1.6, a: 1.9 },
  { p: 2.7, lo: 2.2, hi: 3.2, a: 2.6 },
  { p: 1.9, lo: 1.5, hi: 2.4, a: 2.1 },
  { p: 0.7, lo: 0.4, hi: 1.0, a: 0.66 },
];

export function AccuracyChart() {
  const ref = useRef<SVGSVGElement>(null);
  const W = 520,
    H = 300,
    P = 36,
    M = 4;
  const x = (v: number) => P + (v / M) * (W - P * 1.5);
  const y = (v: number) => H - P - (v / M) * (H - P * 1.6);
  const inBand = LEDGER.filter((d) => d.a >= d.lo && d.a <= d.hi).length;
  useEffect(() => {
    if (!ref.current || reduced()) return;
    const els = ref.current.querySelectorAll("[data-pt]");
    const obs = new IntersectionObserver(
      (es) => {
        if (es[0].isIntersecting) {
          gsap.fromTo(els, { opacity: 0, scale: 0.4, transformOrigin: "center" }, { opacity: 1, scale: 1, duration: 0.5, stagger: 0.08, ease: "back.out(2)" });
          obs.disconnect();
        }
      },
      { threshold: 0.4 },
    );
    obs.observe(ref.current);
    return () => obs.disconnect();
  }, []);
  return (
    <div className="rounded-2xl border border-line bg-panel/60 p-5">
      <div className="flex items-center justify-between">
        <span className="font-mono text-[11px] uppercase tracking-[0.08em] text-faint">Predicted vs actual CTR %</span>
        <Tag>Illustrative</Tag>
      </div>
      <svg ref={ref} viewBox={`0 0 ${W} ${H}`} className="mt-3 w-full">
        {[0, 1, 2, 3, 4].map((t) => (
          <g key={t}>
            <line x1={x(0)} x2={x(M)} y1={y(t)} y2={y(t)} stroke="var(--c-line)" />
            <text x={P - 10} y={y(t) + 3} textAnchor="end" fill="var(--c-faint)" style={{ font: "10px var(--font-mono)" }}>
              {t}
            </text>
            <text x={x(t)} y={H - P + 16} textAnchor="middle" fill="var(--c-faint)" style={{ font: "10px var(--font-mono)" }}>
              {t}
            </text>
          </g>
        ))}
        <line x1={x(0)} y1={y(0)} x2={x(M)} y2={y(M)} stroke="var(--c-line-strong)" strokeDasharray="4 4" />
        {LEDGER.map((d, k) => {
          const hit = d.a >= d.lo && d.a <= d.hi;
          return (
            <g key={k} data-pt>
              <line x1={x(d.p)} x2={x(d.p)} y1={y(d.lo)} y2={y(d.hi)} stroke={hit ? "#7b68f5" : "#ff8a8a"} strokeWidth="6" strokeLinecap="round" opacity="0.35" />
              <circle cx={x(d.p)} cy={y(d.a)} r="5" fill={hit ? "#3ddcff" : "#ff8a8a"} />
            </g>
          );
        })}
        <text x={W / 2} y={H - 4} textAnchor="middle" fill="var(--c-faint)" style={{ font: "10px var(--font-mono)" }}>
          predicted
        </text>
      </svg>
      <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 font-mono text-[11.5px] text-muted">
        <span>
          <span className="mr-1.5 inline-block h-2 w-2 rounded-full bg-[#3ddcff]" />
          actual inside band ({inBand}/{LEDGER.length})
        </span>
        <span>
          <span className="mr-1.5 inline-block h-2 w-2 rounded-full bg-[#ff8a8a]" />
          miss, logged and learned from
        </span>
      </div>
    </div>
  );
}

/* ---------------- Budget at risk: the brand's own numbers ---------------- */

function inrShort(v: number) {
  if (v >= 1e7) return `₹${(v / 1e7).toFixed(2)} Cr`;
  if (v >= 1e5) return `₹${(v / 1e5).toFixed(1)} L`;
  return `₹${Math.round(v).toLocaleString("en-IN")}`;
}

export function BudgetCalculator() {
  const [spend, setSpend] = useState(10); // ₹ lakh / month
  const [loser, setLoser] = useState(30); // % of spend on ads that underperform (your estimate)
  const monthly = spend * 1e5 * (loser / 100);
  const yearly = monthly * 12;
  const out = useRef<HTMLDivElement>(null);
  return (
    <div className="grid gap-4 rounded-2xl border border-line bg-panel/60 p-6 md:grid-cols-[1fr_1fr]">
      <div className="flex flex-col gap-6">
        <label className="block">
          <div className="flex justify-between font-mono text-[12px] text-faint">
            <span>Monthly Meta spend</span>
            <span className="text-fg">₹{spend} L</span>
          </div>
          <input type="range" min={1} max={100} value={spend} onChange={(e) => setSpend(+e.target.value)} className="mt-3 w-full accent-[#7b68f5]" />
        </label>
        <label className="block">
          <div className="flex justify-between font-mono text-[12px] text-faint">
            <span>Share spent on ads that lose (your estimate)</span>
            <span className="text-fg">{loser}%</span>
          </div>
          <input type="range" min={5} max={60} value={loser} onChange={(e) => setLoser(+e.target.value)} className="mt-3 w-full accent-[#7b68f5]" />
        </label>
        <p className="font-mono text-[11px] leading-relaxed text-faint">Your inputs, your math. PerfX&apos;s job is to move this money onto predicted winners before it&apos;s spent.</p>
      </div>
      <div ref={out} className="flex flex-col justify-center rounded-xl border border-line bg-[#090a10] p-6">
        <span className="font-mono text-[11px] uppercase tracking-[0.08em] text-faint">Budget at risk</span>
        <span className="mt-2 bg-gradient-to-r from-[#a99cff] to-[#3ddcff] bg-clip-text text-[44px] font-semibold tracking-[-0.03em] text-transparent">{inrShort(monthly)}</span>
        <span className="font-mono text-[12px] text-muted">per month · {inrShort(yearly)} a year</span>
      </div>
    </div>
  );
}

/* ---------------- Live metric ticker (true system facts) ---------------- */

export function SpecStrip() {
  const items = [
    ["8", "public India datasets"],
    ["48", "attributes per agent"],
    ["400", "agents per test"],
    ["1:1", "agent per model call"],
  ];
  return (
    <div className="grid grid-cols-2 border-y border-line md:grid-cols-4">
      {items.map(([a, b], k) => (
        <div key={b} className={`px-6 py-7 ${k ? "md:border-l md:border-line" : ""} ${k % 2 ? "border-l border-line md:border-l" : ""}`}>
          <div className="text-[34px] font-semibold tracking-[-0.03em]">{a}</div>
          <div className="mt-1 font-mono text-[11.5px] uppercase tracking-[0.06em] text-faint">{b}</div>
        </div>
      ))}
    </div>
  );
}
