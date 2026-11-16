import { cache } from "react";
import { getAiThemes, type AiThemes } from "@/lib/report-ai";

// One AI read per request even when two sections show it
const load = cache(async (simId: string, labels: string) => {
  const map = new Map<string, string>(JSON.parse(labels));
  // Never break the report: if the AI read fails, the section just doesn't show
  return getAiThemes(simId, (id) => map.get(id) ?? "Ad").catch((e) => {
    console.error("AI reasons failed", e instanceof Error ? e.message : e);
    return null;
  });
});

const pct = (x: number) => `${Math.round(x * 100)}%`;

/** Takeaways from everything people said: top reasons people passed and clicked, each with a real quote. */
export async function AiTakeaways({ simId, labels }: { simId: string; labels: [string, string][] }) {
  const t = await load(simId, JSON.stringify(labels));
  if (!t) return null;
  const against = t.themes.filter((x) => x.kind === "against").slice(0, 3);
  const forr = t.themes.filter((x) => x.kind === "for").slice(0, 2);
  return (
    <div className="mt-6 rounded-2xl border border-line p-4">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <div className="eyebrow">What people said</div>
        <span className="text-xs text-faint">AI read {t.read} answers · shares counted from them · quotes are real answers</span>
      </div>
      <ul className="space-y-3">
        {[...against, ...forr].map((x) => (
          <li key={x.key} className="flex gap-3 text-[15px] leading-relaxed">
            <span className={`mt-2 h-2 w-2 shrink-0 rounded-full ${x.kind === "for" ? "bg-emerald-400" : "bg-rose-400"}`} />
            <div>
              <span className="font-semibold tabular-nums">{pct(x.share)}</span> of people who {x.kind === "for" ? "clicked" : "passed"}: <span className="font-medium">{x.label}</span>
              {x.quotes[0] ? (
                <figure className="mt-1 border-l-2 border-line pl-3 text-sm text-muted">
                  <blockquote>&ldquo;{x.quotes[0].text}&rdquo;</blockquote>
                  <figcaption className="mt-0.5 text-xs text-faint">{x.quotes[0].who}</figcaption>
                </figure>
              ) : null}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Full theme table, per ad: how often each reason came up among people who passed or clicked that ad. */
export async function AiThemeTable({ simId, labels }: { simId: string; labels: [string, string][] }) {
  const t: AiThemes | null = await load(simId, JSON.stringify(labels));
  if (!t) return null;
  const ads = labels.map(([id]) => id);
  const name = new Map(labels);
  const Block = ({ kind }: { kind: "for" | "against" }) => {
    const rows = t.themes.filter((x) => x.kind === kind);
    if (!rows.length) return null;
    return (
      <div className="mb-5 overflow-x-auto">
        <div className="eyebrow mb-1.5">{kind === "against" ? "Why people passed" : "Why people clicked"}</div>
        <table className="table min-w-[640px]">
          <thead>
            <tr><th>Reason</th><th className="text-right">All ads</th>{ads.map((a) => <th key={a} className="max-w-[11rem] text-right"><span className="line-clamp-2 whitespace-normal text-right">{name.get(a)}</span></th>)}</tr>
          </thead>
          <tbody>
            {rows.map((x) => (
              <tr key={x.key}>
                <td className="font-medium">{x.label}</td>
                <td className="text-right tabular-nums">{pct(x.share)} <span className="text-xs text-faint">{x.count}/{x.base}</span></td>
                {ads.map((a) => {
                  const c = x.byAd[a];
                  return <td key={a} className="text-right tabular-nums">{c && c.base ? <>{pct(c.count / c.base)} <span className="text-xs text-faint">{c.count}/{c.base}</span></> : <span className="text-faint">–</span>}</td>;
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  };
  return (
    <div>
      <Block kind="against" />
      <Block kind="for" />
      <p className="text-xs text-faint">From {t.read} answers read by AI ({t.passed} who passed, {t.clicked} who clicked). An answer can give more than one reason.</p>
    </div>
  );
}
