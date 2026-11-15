"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

type Progress = { status: string; totalCalls: number; doneCalls: number; costInr: number; costCapInr: number; error: string | null };

/** Drives the simulation: calls /step repeatedly while this page is open. */
export function RunProgress({ simulationId, initial }: { simulationId: string; initial: Progress }) {
  const router = useRouter();
  const [p, setP] = useState(initial);
  const [err, setErr] = useState<string | null>(null);
  const running = useRef(false);

  useEffect(() => {
    let stop = false;
    async function loop() {
      if (running.current) return;
      running.current = true;
      let failures = 0;
      while (!stop) {
        try {
          const res = await fetch(`/api/simulations/${simulationId}/step`, { method: "POST" });
          const json = await res.json();
          if (!res.ok) throw new Error(json.error ?? "Step failed");
          setP(json);
          failures = 0;
          if (!["preparing", "running", "aggregating", "diagnosing"].includes(json.status)) {
            router.refresh();
            break;
          }
        } catch (e) {
          failures++;
          setErr(e instanceof Error ? e.message : String(e));
          if (failures >= 5) break;
          await new Promise((r) => setTimeout(r, 3000));
        }
      }
      running.current = false;
    }
    loop();
    return () => {
      stop = true;
    };
  }, [simulationId, router]);

  const pctDone = p.totalCalls ? Math.round((p.doneCalls / p.totalCalls) * 100) : 0;
  const stage = p.status === "preparing" ? "Finding people who match your audience (creating more test personas if needed)" : p.status === "diagnosing" ? "Writing why + fix notes" : pctDone === 0 ? "Sampling personas" : pctDone < 100 ? "Personas reacting to your ads" : "Ranking results";

  return (
    <div className="rounded-lg border border-stone-200 bg-white p-6">
      <div className="flex items-center justify-between text-sm">
        <span className="font-medium">{stage}…</span>
        <span className="tabular-nums text-stone-500">{p.doneCalls} / {p.totalCalls} calls · {pctDone}%</span>
      </div>
      <div className="mt-3 h-2 overflow-hidden rounded bg-stone-100">
        <div className="h-full bg-indigo-600 transition-all" style={{ width: `${pctDone}%` }} />
      </div>
      <div className="mt-3 flex justify-between text-xs text-stone-500">
        <span>Cost so far: ₹{p.costInr.toFixed(2)} of ₹{p.costCapInr} cap</span>
        <span>You can close this page; the run continues in the background.</span>
      </div>
      {err ? <p className="mt-3 text-sm text-red-600">{err}</p> : null}
    </div>
  );
}
