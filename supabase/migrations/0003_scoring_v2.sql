-- PerfX scoring v0.2 (15 Nov 2026)
-- Stage scores (stop / hold / click / buy intent), goal-weighted overall score,
-- SSR-style purchase intent (free text -> 1-5 by text similarity), confidence,
-- why + fix diagnosis, "ask the audience" follow-ups, and share links.

-- New run phase: results are ranked, the why + fix notes are still being written.
alter table public.simulations drop constraint if exists simulations_status_check;
alter table public.simulations add constraint simulations_status_check
  check (status in ('draft', 'running', 'aggregating', 'diagnosing', 'done', 'failed', 'cancelled', 'capped'));

alter table public.simulations
  add column if not exists was_capped boolean not null default false,
  add column if not exists scoring_version text,
  add column if not exists share_token text unique,
  add column if not exists share_created_at timestamptz,
  add column if not exists share_created_by uuid references auth.users(id);

-- Each persona's own words on purchase intent, and what the text-similarity step made of it.
alter table public.sim_reactions
  add column if not exists intent_text text,
  add column if not exists intent_dist jsonb,      -- [p1..p5], sums to 1
  add column if not exists intent_score numeric;   -- 0..1 (1 = definitely buy)

alter table public.sim_results
  add column if not exists hold_rate numeric,        -- watched / stopped
  add column if not exists click_given_hold numeric, -- clicked / watched
  add column if not exists stage_scores jsonb,       -- {stop, hold, click, buy} 0..100
  add column if not exists buy_source text,          -- 'ssr' | 'ladder'
  add column if not exists intent_dist jsonb,        -- mean [p1..p5] across watchers
  add column if not exists score_low numeric,        -- 90% range of the overall score
  add column if not exists score_high numeric,
  add column if not exists win_chance numeric,       -- share of re-samples where this option ranks #1
  add column if not exists confidence text check (confidence in ('high', 'medium', 'low')),
  add column if not exists diagnosis jsonb,          -- {verdict, won_because[], lost_because[], fix, weakest_stage}
  add column if not exists diagnosis_status text not null default 'pending' check (diagnosis_status in ('pending', 'working', 'done', 'skipped', 'failed')),
  add column if not exists diagnosis_claimed_at timestamptz;

-- Follow-up questions asked to the same personas after a run.
create table if not exists public.sim_questions (
  id uuid primary key default gen_random_uuid(),
  simulation_id uuid not null references public.simulations(id) on delete cascade,
  option_id uuid references public.simulation_options(id) on delete set null,
  question text not null check (char_length(question) between 3 and 300),
  answers jsonb not null default '[]',   -- [{tier, gender, age, answer}]  (no persona codes)
  summary jsonb,                         -- {themes:[{theme, share, quote}], one_line}
  cost_inr numeric not null default 0,
  model text,
  prompt_version text,
  asked_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);
create index if not exists sim_questions_sim on public.sim_questions (simulation_id, created_at);

alter table public.sim_questions enable row level security;
create policy "members read questions" on public.sim_questions for select using (public.can_access_simulation(simulation_id));
-- Inserts happen server-side after a role check (run_simulations); no direct client writes.
