-- 0007: Lead-ad goal + Meta connection and launches (16 Nov 2026)

-- 1. Lead ads: new simulation goal "get_leads" (form-fill replaces buy)
alter table public.simulations drop constraint if exists simulations_goal_check;
alter table public.simulations add constraint simulations_goal_check
  check (goal in ('pick_winner', 'test_angle', 'test_offer', 'get_leads', 'backtest'));

-- 2. Meta connection per brand. The access token is encrypted by the app (AES-256-GCM)
--    before it is stored; the database never sees it in plain text. Server-side only:
--    no policies for signed-in users, so only the service role can read or write it.
create table if not exists public.meta_connections (
  brand_id uuid primary key references public.brands(id) on delete cascade,
  meta_user_id text not null,
  meta_user_name text,
  token_ciphertext text not null,
  token_expires_at timestamptz,
  ad_account_id text,
  ad_account_name text,
  page_id text,
  page_name text,
  connected_by uuid references auth.users(id),
  connected_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.meta_connections enable row level security;
revoke all on public.meta_connections from anon, authenticated;
grant all on public.meta_connections to service_role;


-- 3. Campaigns PerfX built in Meta. Always created PAUSED; "Go live" is a separate step.
create table if not exists public.meta_launches (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null references public.brands(id) on delete cascade,
  test_plan_id uuid references public.test_plans(id) on delete set null,
  simulation_id uuid references public.simulations(id) on delete set null,
  objective text not null check (objective in ('OUTCOME_SALES', 'OUTCOME_LEADS', 'OUTCOME_TRAFFIC')),
  status text not null default 'building' check (status in ('building', 'paused', 'live', 'failed', 'stopped')),
  campaign_id text,
  adset_ids text[] not null default '{}',
  ad_ids text[] not null default '{}',
  daily_budget_inr numeric not null,
  days int not null,
  targeting jsonb not null default '{}',
  error text,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  went_live_at timestamptz,
  went_live_by uuid references auth.users(id)
);
alter table public.meta_launches enable row level security;
create policy "brand scoped read" on public.meta_launches for select using (public.can_access_brand(brand_id));
grant select on public.meta_launches to authenticated;
grant all on public.meta_launches to service_role;
create index if not exists meta_launches_brand on public.meta_launches (brand_id, created_at desc);

-- 4. Creative variations: AI-written variants of an existing ad (copy + concept; images later)
create table if not exists public.creative_variations (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null references public.brands(id) on delete cascade,
  creative_id uuid not null references public.creatives(id) on delete cascade,
  axis text not null,               -- what changes: hook / angle / offer / language / format / audience
  title text not null,
  hook text,
  on_screen_text text,
  headline text,
  primary_text text,
  visual_direction text,
  script jsonb not null default '[]', -- [{"sec": "0-3", "shot": "...", "text": "..."}]
  kept boolean not null default false,
  brief_id uuid references public.briefs(id) on delete set null,
  model text,
  prompt_version text,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);
alter table public.creative_variations enable row level security;
create policy "brand scoped" on public.creative_variations for all using (public.can_access_brand(brand_id)) with check (public.can_access_brand(brand_id));
grant select, insert, update, delete on public.creative_variations to authenticated;
grant all on public.creative_variations to service_role;
create index if not exists creative_variations_creative on public.creative_variations (creative_id, created_at desc);
