import { Card } from "@/components/ui";
import type { MissPattern } from "@/lib/backtest";
import { TAG_LABEL } from "@/lib/tags";

/** B19: which kinds of ads PerfX misreads on back-tests (worst first). */
export function MissPatterns({ rows, minN, pooled = false }: { rows: MissPattern[]; minN: number; pooled?: boolean }) {
  const shown = rows.slice(0, 12);
  return (
    <Card title={pooled ? "What PerfX misreads · all back-tests" : "What PerfX misreads"}>
      {shown.length ? (
        <div className="overflow-x-auto">
          <table className="table min-w-[640px] text-sm">
            <thead><tr><th>Ads where…</th><th className="text-right">Matchups</th><th className="text-right">PerfX right</th><th className="text-right">Over-rated</th><th className="text-right">Under-rated</th><th>Reads as</th></tr></thead>
            <tbody>
              {shown.map((r) => (
                <tr key={`${r.key}${r.value}`}>
                  <td>{TAG_LABEL[r.key] ?? r.key} = <strong>{r.value}</strong></td>
                  <td className="text-right tabular-nums">{r.n}</td>
                  <td className={`text-right tabular-nums ${r.accuracy < 0.5 ? "font-semibold text-red-600" : ""}`}>{Math.round(r.accuracy * 100)}%</td>
                  <td className="text-right tabular-nums">{r.overrated}</td>
                  <td className="text-right tabular-nums">{r.underrated}</td>
                  <td className="text-xs text-muted">
                    {r.overrated > r.underrated * 2 && r.overrated >= 2 ? "Audience likes these more than real people do" : r.underrated > r.overrated * 2 && r.underrated >= 2 ? "Audience likes these less than real people do" : "Mixed"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="text-sm text-muted">Not enough matchups yet to see patterns (each row needs {minN}+ matchups where only one of the two ads has that tag).</p>
      )}
      <p className="mt-2 text-xs text-faint">
        Each row counts matchups where only one of the two ads has that tag. A consistent &quot;over-rated&quot; on, say, offer = % off means the simulated audience reacts to discounts more than real buyers: fix the personas or prompts for that, then re-run the back-test. Small counts are noise.
      </p>
    </Card>
  );
}
