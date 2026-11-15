-- 0010: Ideal customer per brand + population builder (16 Nov 2026)

-- Brand's ideal customer: who they sell to. Default for every simulation; each run can override.
alter table public.brands
  add column if not exists customer_type text not null default 'b2c' check (customer_type in ('b2c', 'b2b')),
  add column if not exists icp jsonb not null default '{}',       -- structured target (see src/lib/engine/audience.ts Target) + description
  add column if not exists icp_source text;                       -- set | typed | meta | website

-- Personas: where each one came from and whether it has earned trust yet
alter table public.personas
  add column if not exists origin text not null default 'seed' check (origin in ('seed', 'generated')),
  add column if not exists pool_status text not null default 'active' check (pool_status in ('provisional', 'active', 'rejected')),
  add column if not exists persona_type text not null default 'b2c' check (persona_type in ('b2c', 'b2b')),
  add column if not exists segment_key text,                      -- e.g. b2c|F|25-34|Tier 2  (for coverage and nightly top-up)
  add column if not exists skeleton jsonb;                        -- the data-sampled facts the life story had to respect
update public.personas set origin = 'generated', pool_status = 'provisional' where generated_for is not null and origin = 'seed';
create index if not exists personas_segment on public.personas (set_version, persona_type, segment_key);

-- Run-level audience facts for the detailed view
alter table public.simulations
  add column if not exists audience_quality text;                -- ready | topped_up | new_audience

-- Segments brands asked for, so the nightly agent knows what to build ahead
create table if not exists public.segment_demand (
  segment_key text primary key,
  target jsonb not null,
  persona_type text not null default 'b2c',
  requests int not null default 0,
  last_requested_at timestamptz not null default now(),
  last_topped_up_at timestamptz
);
alter table public.segment_demand enable row level security;  -- service role only
grant all on public.segment_demand to service_role;
alter table public.brands add column if not exists icp_suggestions jsonb not null default '[]';  -- [{source, label, why, target}]
