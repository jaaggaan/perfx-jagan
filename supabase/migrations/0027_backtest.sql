-- 0027: Back-test v2 (29 Nov 2026). One field on the simulation holds the back-test setup:
-- metric, ad sets (which ads really ran against each other), a snapshot of the real results,
-- the brand's own picks and the plain-AI baseline. The simulated audience never sees this field.
alter table public.simulations
  add column if not exists backtest jsonb not null default '{}';
