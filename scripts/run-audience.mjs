// Read-only: who did each recent run pick? Usage: node --env-file=.env.local scripts/run-audience.mjs [N=5]
import { createClient } from "@supabase/supabase-js";
const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const N = Number(process.argv[2] ?? 5);
const { data: brands } = await db.from("brands").select("id,name,category");
const { data: sims } = await db.from("simulations").select("id,created_at,brand_id,target,context,status").order("created_at", { ascending: false }).limit(N);
const tally = (arr) => Object.entries(arr.reduce((m, k) => ((m[k] = (m[k] ?? 0) + 1), m), {})).sort((a, b) => b[1] - a[1]);
for (const s of sims) {
  const brand = brands.find((b) => b.id === s.brand_id);
  const { data: aud } = await db.from("sim_audience").select("persona_id").eq("simulation_id", s.id);
  const ids = (aud ?? []).map((a) => a.persona_id);
  const people = [];
  for (let i = 0; i < ids.length; i += 200) {
    const { data } = await db.from("personas").select("industry_pool,relevant_sectors,profile").in("id", ids.slice(i, i + 200));
    people.push(...(data ?? []));
  }
  const n = people.length || 1;
  const pct = (k) => `${Math.round((100 * k) / n)}%`;
  const nature = people.filter((p) => p.profile?.nature).length;
  const opin = people.filter((p) => p.profile?.opinions).length;
  console.log(`\n${s.created_at.slice(0, 16)}  ${s.id.slice(0, 8)}  ${s.status}  brand: ${brand?.name} (${brand?.category})`);
  console.log(`  chosen pool: ${s.target?.industry ?? "consumer"}   sector: ${s.target?.sector ?? "-"}   mix: ${JSON.stringify(s.context?.sector_mix ?? s.context?.opinion_set ?? null)}`);
  console.log(`  people: ${people.length}   nature card: ${pct(nature)}   opinion card: ${pct(opin)}`);
  console.log(`  pools: ${tally(people.map((p) => p.industry_pool ?? "consumer")).map(([k, v]) => `${k} ${pct(v)}`).join(", ")}`);
  console.log(`  top sectors: ${tally(people.flatMap((p) => p.relevant_sectors ?? [])).slice(0, 5).map(([k, v]) => `${k} ${pct(v)}`).join(", ")}`);
}
