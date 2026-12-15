"use client";

import DitherVeil from "@/components/perfx/DitherVeil";
import RingsBg from "@/components/perfx/RingsBg";
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/dash/card";
import { Badge } from "@/components/dash/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/dash/table";
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/dash/chart";
import { Atom, BarChart3, Compass, Gem, Home, Image, LogOut, Plus, Send, SlidersHorizontal, CheckSquare, ChevronDown } from "lucide-react";

// PerfX app dashboard (demo): same structure as the app's home, in the landing's black and purple.
const PURPLE = "linear-gradient(180deg, #b7acff, #8f80f0)";

const NAV = [
  { label: "Home", icon: Home, active: true },
  { label: "Discovery", icon: Compass },
  { label: "Simulations", icon: Atom },
  { label: "Ad Creative", icon: Image },
  { label: "Deploy", icon: Send },
  { label: "Reports", icon: BarChart3 },
  { label: "Ledger", icon: CheckSquare },
  { label: "Brand", icon: Gem },
];

const STATS = [
  { label: "Running now", value: "0", note: "No runs in progress" },
  { label: "Waiting for review", value: "3", note: "Make your blind pick, then approve" },
  { label: "Live micro-tests", value: "0", note: "Small real-money checks" },
  { label: "Prediction accuracy", value: "Collecting", note: "Shown after 10 predictions are checked against real results" },
];

const RUNS = [
  { date: "16 Dec 2026", name: "Diwali sale reel", variants: 3, status: "Waiting review" },
  { date: "15 Dec 2026", name: "Skincare carousel", variants: 4, status: "Completed" },
  { date: "14 Dec 2026", name: "Festive combo static", variants: 2, status: "Completed" },
  { date: "12 Dec 2026", name: "Protein bar video", variants: 5, status: "Running" },
];

const SEGMENTS = [
  { segment: "Metro 18-24", ctr: 3.4 },
  { segment: "Metro 25-34", ctr: 2.9 },
  { segment: "Tier-2 18-24", ctr: 3.8 },
  { segment: "Tier-2 25-34", ctr: 2.6 },
  { segment: "Women 35+", ctr: 2.2 },
];

const CHART_CONFIG = {
  ctr: { label: "Predicted CTR (%)", color: "#9E6BFC" },
} satisfies ChartConfig;

const STATUS_STYLE: Record<string, string> = {
  "Waiting review": "border-[#9E6BFC]/50 bg-[#9E6BFC]/15 text-[#d9ccff]",
  Completed: "border-[#c6f36b]/40 bg-[#c6f36b]/10 text-[#c6f36b]",
  Running: "border-[#9de8ff]/40 bg-[#9de8ff]/10 text-[#9de8ff]",
};

export default function DashboardPage() {
  return (
    <main className="dash-root relative flex min-h-screen w-full text-white" style={{ fontFamily: '"Space Mono", monospace' }}>
      <style>{`
        .dash-root button, .dash-root a { transition: transform 0.2s ease, background-color 0.2s ease, color 0.2s ease; }
        .dash-root button:hover, .dash-root a:hover { transform: scale(1.02); }
      `}</style>

      <RingsBg />

      {/* Sidebar */}
      <aside className="relative z-10 flex w-[260px] shrink-0 flex-col border-r border-white/10 bg-[#0a0a0e]/30 p-5 backdrop-blur-sm">
        <img src="/brand/perfx-logo-transparent-white.svg" alt="PerfX" className="h-9 w-auto self-start" />
        <p className="mt-8 text-[11px] uppercase tracking-[0.18em] text-white/50">Agency · ABC</p>
        <button className="mt-2 flex h-11 items-center justify-between rounded-xl border border-white/15 bg-white/[0.03] px-4 text-[14px]">
          bottles <ChevronDown className="h-4 w-4 text-white/60" />
        </button>

        <nav className="mt-6 flex flex-col gap-1">
          {NAV.map(({ label, icon: Icon, active }) => (
            <a
              key={label}
              href="#"
              className={`flex items-center gap-3 rounded-xl px-4 py-3 text-[14px] ${active ? "border border-[#9E6BFC]/50 bg-[#9E6BFC]/15 text-white" : "text-white/70 hover:bg-white/5 hover:text-white"}`}
            >
              <Icon className="h-5 w-5" /> {label}
            </a>
          ))}
        </nav>

        <a href="#" className="mt-auto flex items-center gap-3 rounded-xl px-4 py-3 text-[14px] text-white/70 hover:bg-white/5 hover:text-white">
          <SlidersHorizontal className="h-5 w-5" /> Settings
        </a>
        <div className="mt-4 flex items-center gap-3 rounded-xl border border-white/10 bg-white/[0.03] p-3">
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10 text-[13px]">J</span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[12px]">jaaggaan777@g…</p>
            <p className="text-[11px] text-white/50">Founder / CMO</p>
          </div>
          <LogOut className="h-4 w-4 text-white/60" />
        </div>
      </aside>

      {/* Main */}
      <section className="relative z-10 flex min-w-0 flex-1 flex-col">
        {/* Top bar */}
        <header className="flex items-center justify-between border-b border-white/10 px-8 py-5">
          <p className="text-[15px] text-white/70">Home</p>
          <button className="inline-flex items-center gap-2 rounded-full px-6 py-3 text-[14px] font-semibold text-[#14102a] shadow-[0_10px_30px_-12px_rgba(143,128,240,0.8)] hover:brightness-110" style={{ background: PURPLE }}>
            <Plus className="h-4 w-4" /> New simulation
          </button>
        </header>

        <div className="flex flex-1 flex-col gap-6 p-8">
          <div>
            <p className="text-[12px] uppercase tracking-[0.18em] text-white/50">Wednesday, 16 December</p>
            <h1 className="mt-2 text-[36px] font-medium tracking-[-0.03em]">bottles</h1>
            <div className="mt-3 flex items-center gap-3"><Badge variant="outline" className={STATUS_STYLE["Waiting review"]}>3 reports waiting for review</Badge></div>
          </div>

          {/* Hero card */}
          <div className="relative overflow-hidden rounded-3xl border border-white/10 bg-[#0c0c11]/40 backdrop-blur-sm">
            <div className="pointer-events-none absolute -right-20 -top-20 h-[420px] w-[420px] rounded-full bg-[#9E6BFC]/15 blur-3xl" aria-hidden="true" />
            <div className="relative grid items-center gap-8 p-10 lg:grid-cols-[1.1fr_1fr]">
              <div>
                <p className="text-[12px] uppercase tracking-[0.18em] text-white/50">Bottles · Simulated Indian audience</p>
                <h2 className="mt-4 text-[40px] font-medium leading-[1.1] tracking-[-0.03em]">
                  Know which ad wins <br />
                  <span className="bg-gradient-to-r from-[#b7acff] via-[#9de8ff] to-[#c6f36b] bg-clip-text text-transparent">before you spend.</span>
                </h2>
                <p className="mt-5 max-w-lg text-[15px] leading-relaxed text-white/70">
                  Simulated shoppers scroll a real-looking feed, stop, watch, click and tell you why. You get a ranked report in minutes.
                </p>
                <div className="mt-8 flex flex-wrap gap-3">
                  <button className="rounded-xl px-6 py-3 text-[14px] font-semibold text-[#14102a]" style={{ background: PURPLE }}>Test new ads</button>
                  <button className="rounded-xl border border-white/20 px-6 py-3 text-[14px] text-white hover:bg-white/5">See who you sell to</button>
                </div>
                <div className="mt-6 flex flex-wrap gap-5 text-[13px] text-white/70">
                  <span className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full bg-[#9de8ff]" /> Stopped scrolling</span>
                  <span className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full bg-[#b7acff]" /> Clicked</span>
                  <span className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full bg-[#c6f36b]" /> Would buy</span>
                </div>
              </div>
              <div className="flex items-center justify-center">
                <div className="relative h-[420px] w-full overflow-hidden rounded-2xl" style={{ minHeight: 360 }}>
                  <DitherVeil
                    src="https://images.unsplash.com/photo-1737071371043-761e02b1ef95?q=80&w=1400&auto=format&fit=crop"
                    pattern="floyd"
                    pixelSize={2}
                    inkColor="#120f17"
                    paperColor="#f4f1ea"
                    revealRadius={200}
                    softness={0.6}
                    linger={1}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Stat cards */}
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            {STATS.map((s) => (
              <Card key={s.label} className="relative overflow-hidden rounded-2xl border-white/10 bg-[#0c0c11]/40 backdrop-blur-sm p-6 text-white">
                <span className="absolute inset-x-0 top-0 h-px" style={{ background: "linear-gradient(90deg, #9E6BFC, #9de8ff, #c6f36b)" }} aria-hidden="true" />
                <p className="text-[11px] uppercase tracking-[0.18em] text-white/50">{s.label}</p>
                <p className={`mt-3 font-medium ${s.value === "Collecting" ? "text-[22px] text-[#b7acff]" : "text-[40px] tracking-[-0.03em]"}`}>{s.value}</p>
                <p className="mt-2 text-[13px] leading-relaxed text-white/55">{s.note}</p>
              </Card>
            ))}
          </div>

          {/* Chart and recent runs (sample data) */}
          <div className="grid gap-4 xl:grid-cols-[1fr_1.4fr]">
            <Card className="rounded-2xl border-white/10 bg-[#0c0c11]/40 backdrop-blur-sm p-6 text-white">
              <CardHeader className="p-0">
                <CardTitle className="text-[16px] font-medium">Predicted CTR by segment</CardTitle>
                <CardDescription className="text-white/50">Sample output for illustration</CardDescription>
              </CardHeader>
              <CardContent className="p-0 pt-6">
                <ChartContainer config={CHART_CONFIG} className="h-[260px] w-full">
                  <BarChart data={SEGMENTS} margin={{ left: 0, right: 8 }}>
                    <CartesianGrid vertical={false} stroke="rgba(255,255,255,0.08)" />
                    <XAxis dataKey="segment" tickLine={false} axisLine={false} tick={{ fill: "rgba(255,255,255,0.5)", fontSize: 11 }} />
                    <YAxis tickLine={false} axisLine={false} tick={{ fill: "rgba(255,255,255,0.5)", fontSize: 11 }} />
                    <ChartTooltip cursor={{ fill: "rgba(255,255,255,0.04)" }} content={<ChartTooltipContent />} />
                    <Bar dataKey="ctr" fill="var(--color-ctr)" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ChartContainer>
              </CardContent>
            </Card>

            <Card className="rounded-2xl border-white/10 bg-[#0c0c11]/40 backdrop-blur-sm p-6 text-white">
              <CardHeader className="p-0">
                <CardTitle className="text-[16px] font-medium">Recent runs</CardTitle>
                <CardDescription className="text-white/50">Sample data for illustration</CardDescription>
              </CardHeader>
              <CardContent className="p-0 pt-4">
                <Table>
                  <TableHeader>
                    <TableRow className="border-white/10 hover:bg-transparent">
                      <TableHead className="text-white/50">Date</TableHead>
                      <TableHead className="text-white/50">Creative</TableHead>
                      <TableHead className="text-white/50">Variants</TableHead>
                      <TableHead className="text-white/50">Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {RUNS.map((r) => (
                      <TableRow key={r.name} className="border-white/10 hover:bg-white/[0.03]">
                        <TableCell className="text-white/60">{r.date}</TableCell>
                        <TableCell>{r.name}</TableCell>
                        <TableCell>{r.variants}</TableCell>
                        <TableCell>
                          <Badge variant="outline" className={STATUS_STYLE[r.status]}>{r.status}</Badge>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </div>
        </div>
      </section>
    </main>
  );
}
