-- 0028: Stage winners card (B15, 29 Nov 2026). 90% range per stage (stop, hold, click, buy) from the
-- same 400 re-draws as the overall score, so a stage winner is only crowned when it clearly leads.
alter table public.sim_results
  add column if not exists stage_ranges jsonb;
