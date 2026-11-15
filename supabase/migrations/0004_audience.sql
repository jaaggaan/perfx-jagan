-- PerfX audience v2 (15 Nov 2026)
-- Persona question set (profile fields), test-v2 persona set (copy of test-v1 + generated personas),
-- audience targeting per run, campaign types (cold / warm / past buyers), repeat views + fatigue,
-- and an experimental Meta-style delivery score (ranking uses everyone counted equally, like survey panels).

-- ── Personas ──
alter table public.personas
  add column if not exists profile jsonb not null default '{}',          -- answers to the question set (src/lib/personas/schema.ts)
  add column if not exists meta_interests text[] not null default '{}',  -- Meta's 9 top-level interest categories
  add column if not exists income_month_inr int,                         -- household income per month, parsed
  add column if not exists question_set_version text,
  add column if not exists enriched_at timestamptz,
  add column if not exists generated_for jsonb,                          -- null = hand-written; else the segment it was generated for
  add column if not exists created_by_simulation uuid;

insert into public.persona_sets (version, description, is_test)
values ('test-v2', 'TEST ONLY: test-v1 personas + question-set profile + personas generated to fill audience gaps', true)
on conflict do nothing;

-- Copy the 100 hand-written test personas into test-v2 (test-v1 stays unchanged for old runs).
insert into public.personas (code, set_version, is_test, name, age, gender, city, state, tier, languages, occupation, income,
  education, phone, media_habits, shopping, price_sensitivity, trusts, turn_offs, seasonal, summary)
select code, 'test-v2', true, name, age, gender, city, state, tier, languages, occupation, income,
  education, phone, media_habits, shopping, price_sensitivity, trusts, turn_offs, seasonal, summary
from public.personas where set_version = 'test-v1'
on conflict (set_version, code) do nothing;

create index if not exists personas_set on public.personas (set_version);

-- ── Simulations: campaign type, target audience, mix ──
alter table public.simulations drop constraint if exists simulations_status_check;
alter table public.simulations add constraint simulations_status_check
  check (status in ('draft', 'preparing', 'running', 'aggregating', 'diagnosing', 'done', 'failed', 'cancelled', 'capped'));

alter table public.simulations
  add column if not exists campaign_type text not null default 'prospecting'
    check (campaign_type in ('prospecting', 'retargeting', 'retention', 'advantage_sales', 'launch')),
  add column if not exists target jsonb not null default '{}',        -- {age_min, age_max, genders[], tiers[], interests[], languages[]}
  add column if not exists audience_mix jsonb not null default '{}',  -- {cold, warm, past_buyer} shares
  add column if not exists sample_size int,
  add column if not exists matched_count int,
  add column if not exists generated_count int not null default 0,
  add column if not exists personas_needed int not null default 0,
  add column if not exists prepare_attempts int not null default 0,
  add column if not exists prepare_locked_at timestamptz;  -- one preparing step at a time (page + background)

-- Who is in a run's audience and in what state. Persona ids only; PerfX admins only (personas are hidden from brands).
create table if not exists public.sim_audience (
  simulation_id uuid not null references public.simulations(id) on delete cascade,
  persona_id uuid not null references public.personas(id) on delete cascade,
  brand_state text not null check (brand_state in ('cold', 'warm', 'past_buyer')),
  state_detail text,
  primary key (simulation_id, persona_id)
);
alter table public.sim_audience enable row level security;
create policy "admin audience" on public.sim_audience for all using (public.is_admin()) with check (public.is_admin());

alter table public.sim_reactions
  add column if not exists brand_state text,
  add column if not exists exposure int,             -- 1 = first time seeing this ad
  add column if not exists delivery_weight numeric;  -- Meta-style likelihood of being shown this ad (relative)

alter table public.sim_results
  add column if not exists delivered_score numeric,          -- EXPERIMENTAL: reactions weighted by guessed Meta delivery (not used for ranking)
  add column if not exists delivered_stage_scores jsonb,
  add column if not exists by_brand_state jsonb;      -- {cold: {n, click_rate}, warm: …, past_buyer: …}
