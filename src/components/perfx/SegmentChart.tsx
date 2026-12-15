"use client";

import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/dash/card";
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/dash/chart";

// Sample output for the dashboard, as in the PerfX demo (not real results).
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

export default function SegmentChart() {
  return (
    <Card className="rounded-3xl border-white/10 bg-[#0c0c11]/40 p-6 text-white backdrop-blur-sm">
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
  );
}
