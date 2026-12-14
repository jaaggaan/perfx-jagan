import "server-only";
import { createClient } from "@/lib/supabase/server";

export type RecentSimulation = { id: string; name: string; status: string };

/** Last few simulations for the current brand, newest first — shown in the sidebar's "Recents" section. */
export async function getRecentSimulations(brandId: string, limit = 5): Promise<RecentSimulation[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("simulations")
    .select("id, name, status")
    .eq("brand_id", brandId)
    .neq("goal", "backtest")
    .order("created_at", { ascending: false })
    .limit(limit);
  return data ?? [];
}
