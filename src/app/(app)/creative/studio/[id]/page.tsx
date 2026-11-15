import Link from "next/link";
import { notFound } from "next/navigation";
import { requireBrand } from "@/lib/context";
import { createClient } from "@/lib/supabase/server";
import { generateForBrief, requestProduction, setRequestStatus, toggleKeep } from "@/app/actions/studio";
import { Badge, Button, Card, Field, PageHeader, date } from "@/components/ui";

const KIND_LABEL: Record<string, string> = { hook: "Hooks (first 3 seconds)", headline: "Headlines", primary_text: "Primary texts" };

export default async function BriefPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await requireBrand();
  const supabase = await createClient();
  const { data: brief } = await supabase.from("briefs").select("*").eq("id", id).eq("brand_id", ctx.brand.id).maybeSingle();
  if (!brief) notFound();
  const [{ data: copy }, { data: requests }] = await Promise.all([
    supabase.from("generated_copy").select("*").eq("brief_id", id).order("created_at", { ascending: false }),
    supabase.from("production_requests").select("*").eq("brief_id", id).order("created_at", { ascending: false }),
  ]);

  return (
    <div className="max-w-5xl space-y-6">
      <PageHeader eyebrow={<Link href="/creative/studio" className="hover:text-fg">← Studio</Link>} title={brief.title} subtitle={[brief.angle, brief.offer, brief.language, brief.format, brief.segment].filter(Boolean).join(" · ")} />
      {brief.notes ? <p className="glass rounded-2xl px-5 py-4 text-sm leading-relaxed text-stone-600">{brief.notes}</p> : null}

      <Card title="AI copy and hooks" actions={<form action={generateForBrief}><input type="hidden" name="brief_id" value={brief.id} /><Button variant="secondary">Generate 5 more of each</Button></form>}>
        {copy?.length ? (
          <div className="grid gap-4 md:grid-cols-3">
            {(["hook", "headline", "primary_text"] as const).map((k) => (
              <div key={k}>
                <div className="label">{KIND_LABEL[k]}</div>
                <ul className="space-y-1.5">
                  {copy.filter((c) => c.kind === k).map((c) => (
                    <li key={c.id} className={`flex items-start gap-3 rounded-xl border p-3 text-sm leading-snug transition ${c.kept ? "border-emerald-300 bg-emerald-50" : "border-line"}`}>
                      <form action={toggleKeep}>
                        <input type="hidden" name="id" value={c.id} />
                        <input type="hidden" name="kept" value={String(c.kept)} />
                        <button aria-label={c.kept ? "Remove from kept" : "Keep this line"} className={`grid h-5 w-5 shrink-0 place-items-center rounded-md border text-[11px] ${c.kept ? "border-emerald-500 bg-emerald-500 text-ink" : "border-line-strong"}`}>{c.kept ? "✓" : ""}</button>
                      </form>
                      <span>{c.text}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-sm text-stone-500">Generate hooks, headlines and primary texts from this brief. Kept lines go into the production request.</p>
        )}
      </Card>

      <Card title="Production request to the team">
        <form action={requestProduction} className="grid grid-cols-3 items-end gap-3">
          <input type="hidden" name="brief_id" value={brief.id} />
          <div className="col-span-2"><Field label="Deliverables"><input name="deliverables" className="input" placeholder="e.g. 3 Reels 9:16 + 2 statics 4:5 using kept hooks" /></Field></div>
          <Field label="Due date"><input type="date" name="due_date" className="input" /></Field>
          <div><Button>Send request</Button></div>
        </form>
        {requests?.length ? (
          <table className="table mt-4">
            <thead><tr><th>Deliverables</th><th>Due</th><th>Requested</th><th>Status</th></tr></thead>
            <tbody>
              {requests.map((r) => (
                <tr key={r.id}>
                  <td>{r.deliverables}</td>
                  <td>{date(r.due_date)}</td>
                  <td>{date(r.created_at)}</td>
                  <td>
                    <form action={setRequestStatus} className="flex items-center gap-2">
                      <input type="hidden" name="id" value={r.id} />
                      <Badge tone={r.status === "delivered" ? "green" : "amber"}>{r.status.replace("_", " ")}</Badge>
                      <select name="status" defaultValue={r.status} className="input h-8 w-auto py-0 text-xs">
                        <option value="requested">requested</option>
                        <option value="in_production">in production</option>
                        <option value="delivered">delivered</option>
                      </select>
                      <button className="text-xs text-indigo-700">Update</button>
                    </form>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : null}
        <p className="mt-3 text-xs text-stone-500">Delivered files are uploaded in Ad Creative and simulated before they ship.</p>
      </Card>
    </div>
  );
}
