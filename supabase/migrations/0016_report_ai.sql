-- AI read of every reason in a finished simulation (themes with real quotes) and designer briefs, cached per simulation.
alter table public.simulations add column if not exists report_ai jsonb;
