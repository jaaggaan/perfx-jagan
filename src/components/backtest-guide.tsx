/**
 * Back-test data guide (29 Nov 2026, founder): exactly what to download from Meta and how to import it.
 * Shown at the top of Admin → Back-test; open until the brand has results uploaded.
 */
const COLUMNS = [
  ["Campaign name", "needed for cross-ad-set mode"],
  ["Ad set name", "required: ads are only compared inside their ad set"],
  ["Ad name", "required: links each row to its creative"],
  ["Impressions", "required"],
  ["Link clicks", "required (CTR scoring)"],
  ["CTR (link click-through rate)", "optional, worked out from clicks if missing"],
  ["Amount spent (INR)", "for CPA / ROAS"],
  ["Results + Result indicator", "for CPA (leads, purchases, conversations)"],
  ["Purchases + Purchase ROAS", "for ROAS (D2C / e-commerce)"],
];

const PROBLEMS = [
  ["“Imported … but none are single ads”", "You exported from Campaigns or Ad sets. Export again from the Ads tab."],
  ["Everything under “No ad set given”", "The Ad set name column is missing. Add it and export again."],
  ["Ad shows “creative missing”", "File name ≠ ad name. Rename the creative to the exact ad name, then “Re-match ad names to creatives”."],
  ["“needs 2+” on every ad set", "Only 1 usable ad per ad set. Use an account / campaign where 3–6 ads ran in the same ad set."],
  ["“under 5,000 impressions / 50 clicks”", "Too little data to call a winner. Normal: that ad is left out."],
  ["Ads counted twice", "Tick “Replace earlier uploads” when importing a new file."],
];

export function BacktestGuide({ open }: { open: boolean }) {
  return (
    <details open={open} className="glass rounded-2xl p-5 text-[13px] leading-relaxed">
      <summary className="cursor-pointer text-[15px] font-semibold">How to prepare a back-test (step by step)</summary>

      <div className="mt-4 grid gap-5 lg:grid-cols-2">
        <section>
          <div className="eyebrow mb-2">0 · Pick the right ads</div>
          <ul className="list-disc space-y-1 pl-5 text-muted">
            <li><strong className="text-fg">Ad sets where 3–6 ads ran together</strong> (same audience, budget, dates). 4 ads = 6 matchups.</li>
            <li>Each ad has <strong className="text-fg">5,000+ impressions and 50+ link clicks</strong> (30+ results to score on CPA / ROAS).</li>
            <li>Last 12–24 months, one objective per back-test (sales, leads or traffic).</li>
            <li>Client has said OK to using their data (opt-in), and the brand has data consent in PerfX.</li>
            <li>Brand → Profile: “Who you&apos;re selling to” is right (consumers vs businesses): that&apos;s the audience that judges the ads.</li>
          </ul>
        </section>

        <section>
          <div className="eyebrow mb-2">1 · Export the results from Meta Ads Manager</div>
          <ol className="list-decimal space-y-1 pl-5 text-muted">
            <li>Ads Manager → pick the ad account → date range <strong className="text-fg">Maximum</strong> (or last 12–24 months).</li>
            <li>Click the <strong className="text-fg">Ads</strong> tab (third tab, not Campaigns or Ad sets).</li>
            <li>Optional: filter to the campaigns you want. <strong className="text-fg">Untick every row</strong> (a selection exports only those rows).</li>
            <li>Columns → <strong className="text-fg">Customise columns</strong> → add the columns below → Apply. Breakdown: none.</li>
            <li>Download icon (⤓, right of the Reports button) → <strong className="text-fg">Export table data</strong> → .csv → untick “Include summary totals”, keep “Include deleted ads” → Export.</li>
            <li>The file name should contain <strong className="text-fg">“Ads”</strong>, not “Campaigns”.</li>
          </ol>
        </section>

        <section>
          <div className="eyebrow mb-2">Columns to add</div>
          <table className="table text-xs">
            <tbody>
              {COLUMNS.map(([c, why]) => (
                <tr key={c}><td className="font-medium">{c}</td><td className="text-muted">{why}</td></tr>
              ))}
            </tbody>
          </table>
        </section>

        <section>
          <div className="eyebrow mb-2">2 · Download the creatives</div>
          <ol className="list-decimal space-y-1 pl-5 text-muted">
            <li>Only for the ads in the ad sets you picked.</li>
            <li>Images: open the ad in Ads Manager → Edit → Media → download, or save from the ad preview. Videos: Meta Business Suite → Content, or the original files from the creative team / Drive.</li>
            <li><strong className="text-fg">Rename each file to the exact Ad name</strong> (copy it from the CSV). The extension doesn&apos;t matter.</li>
            <li>JPG, PNG, WEBP, MP4 or MOV, up to 50 MB each.</li>
            <li>Tip: keep one Drive folder per brand: <code>Backtests/&lt;Brand&gt;/results.csv</code> + <code>creatives/</code>.</li>
          </ol>
        </section>

        <section>
          <div className="eyebrow mb-2">3 · Import into PerfX (this page)</div>
          <ol className="list-decimal space-y-1 pl-5 text-muted">
            <li>Top-left: select the brand (or + New brand).</li>
            <li><strong className="text-fg">Upload creatives</strong> → drop all files. Each is auto-tagged.</li>
            <li><strong className="text-fg">Upload the results</strong> → choose the CSV → “Replace earlier uploads” ticked → 24 months or 5 years → Import. Check the message says “ad-level”.</li>
            <li>Step 3: pick the metric (CTR for most; CPA for lead ads with 30+ leads; ROAS for D2C with 30+ purchases) and <strong className="text-fg">Same ad set</strong> → Apply.</li>
            <li>Every ad you expect should show “matched” and “yes”. Tick the ad sets, add the brand&apos;s own pick if known.</li>
            <li>Quick for a first look (≈ ₹15 per ad 🔴) → <strong className="text-fg">Run back-test</strong> → wait 3–5 minutes → open the scorecard.</li>
          </ol>
        </section>

        <section>
          <div className="eyebrow mb-2">If something looks wrong</div>
          <table className="table text-xs">
            <tbody>
              {PROBLEMS.map(([p, fix]) => (
                <tr key={p}><td className="font-medium">{p}</td><td className="text-muted">{fix}</td></tr>
              ))}
            </tbody>
          </table>
        </section>
      </div>
    </details>
  );
}
