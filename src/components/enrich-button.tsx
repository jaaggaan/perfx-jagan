"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";

/** Fills the question-set profile for all personas, 10 at a time, while this page is open. */
export function EnrichButton({ remaining: initial }: { remaining: number }) {
  const router = useRouter();
  const [remaining, setRemaining] = useState(initial);
  const [running, setRunning] = useState(false);
  const [cost, setCost] = useState(0);
  const [err, setErr] = useState<string | null>(null);

  async function run() {
    setRunning(true);
    setErr(null);
    let left = remaining;
    let stalls = 0;
    while (left > 0 && stalls < 3) {
      const res = await fetch("/api/admin/personas/enrich", { method: "POST" });
      const json = await res.json();
      if (!res.ok) {
        setErr(json.error ?? "Failed");
        break;
      }
      setCost((c) => c + (json.costInr ?? 0));
      stalls = json.done ? 0 : stalls + 1;
      left = json.remaining;
      setRemaining(left);
    }
    setRunning(false);
    router.refresh();
  }

  return (
    <div className="flex items-center gap-3 text-sm">
      <button type="button" disabled={running || remaining === 0} onClick={run} className="btn-primary h-10 rounded-xl px-4 font-semibold font-medium text-ink disabled:opacity-50">
        {running ? "Enriching…" : remaining ? `Fill question set for ${remaining} personas` : "All personas filled"}
      </button>
      {cost ? <span className="text-stone-500">₹{cost.toFixed(2)} so far</span> : null}
      {err ? <span className="text-red-700">{err}</span> : null}
    </div>
  );
}
