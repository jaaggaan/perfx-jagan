-- PerfX Pre-V0 schema
-- Run in Supabase SQL editor (or `supabase db push`). Safe to run once on a fresh project.

create extension if not exists "pgcrypto";

-- ───────────────────────── People, workspaces, roles ─────────────────────────

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  full_name text,
  is_admin boolean not null default false, -- PerfX internal team
  created_at timestamptz not null default now()
);

-- Roles match the PRD personas
create type public.member_role as enum ('founder_cmo', 'performance_marketer', 'creative_lead', 'agency_strategist');

create table public.workspaces (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);

create table public.workspace_members (
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role public.member_role not null default 'performance_marketer',
  created_at timestamptz not null default now(),
  primary key (workspace_id, user_id)
);

-- Lets the app join members to their profile (name, email)
alter table public.workspace_members
  add constraint workspace_members_profile_fk foreign key (user_id) references public.profiles(id) on delete cascade;

-- Emails invited before they have an account; claimed on first login
create table public.workspace_invites (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  email text not null,
  role public.member_role not null default 'performance_marketer',
  invited_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  unique (workspace_id, email)
);

-- ───────────────────────── Brands and consent ─────────────────────────

create table public.brands (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  name text not null,
  website text,
  category text,
  brand_stage text check (brand_stage in ('new', 'known')),
  products jsonb not null default '[]', -- [{name, price}]
  aov_inr numeric,
  cod_share_pct numeric,
  target_cities text,
  target_tiers text[] not null default '{}',
  languages text[] not null default '{}',
  age_range text,
  genders text,
  kpi text check (kpi in ('ROAS', 'CPA', 'CTR')),
  kpi_target numeric,
  monthly_budget_inr numeric,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.brand_consents (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null references public.brands(id) on delete cascade,
  consent_version text not null,
  consent_text text not null,
  accepted_by uuid references auth.users(id),
  accepted_at timestamptz not null default now(),
  withdrawn_at timestamptz,
  withdrawn_by uuid references auth.users(id)
);

-- ───────────────────────── Past ads (CSV import) ─────────────────────────

create table public.past_ad_imports (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null references public.brands(id) on delete cascade,
  file_name text,
  window_months int not null default 12,
  row_count int not null default 0,
  matched_count int not null default 0,
  column_map jsonb not null default '{}',
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);

create table public.past_ads (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null references public.brands(id) on delete cascade,
  import_id uuid references public.past_ad_imports(id) on delete cascade,
  ad_name text not null,
  campaign_name text,
  start_date date,
  end_date date,
  spend_inr numeric,
  impressions numeric,
  clicks numeric,
  ctr numeric,       -- percent
  cpa_inr numeric,
  roas numeric,
  purchases numeric,
  creative_id uuid,  -- set when matched by ad name
  created_at timestamptz not null default now()
);

-- ───────────────────────── Creatives and option sets ─────────────────────────

create table public.creatives (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null references public.brands(id) on delete cascade,
  name text not null,                 -- used to match past ads by ad name
  kind text not null check (kind in ('image', 'video', 'carousel')),
  file_path text,                     -- storage path in bucket "creatives"
  description text,                   -- what the ad shows (auto or manual)
  primary_text text,
  headline text,
  cta text,
  offer text,
  language text,
  tags jsonb not null default '{}',   -- hook, format, offer, angle, language, faces, on_screen_text, length
  tags_source text default 'none' check (tags_source in ('none', 'auto', 'human')),
  status text not null default 'draft' check (status in ('draft', 'simulated', 'live', 'winner')),
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);

alter table public.past_ads
  add constraint past_ads_creative_fk foreign key (creative_id) references public.creatives(id) on delete set null;

create table public.option_sets (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null references public.brands(id) on delete cascade,
  name text not null,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);

-- One option = creative × copy × offer × language
create table public.option_set_items (
  id uuid primary key default gen_random_uuid(),
  option_set_id uuid not null references public.option_sets(id) on delete cascade,
  creative_id uuid not null references public.creatives(id) on delete cascade,
  label text,
  headline text,
  primary_text text,
  offer text,
  language text
);

-- ───────────────────────── Audience slot (test personas for now) ─────────────────────────

create table public.persona_sets (
  version text primary key,           -- e.g. "test-v1"
  description text,
  is_test boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.personas (
  id uuid primary key default gen_random_uuid(),
  code text not null,                 -- TP-001
  set_version text not null references public.persona_sets(version) on delete cascade,
  is_test boolean not null default true,
  name text,
  age int,
  gender text,
  city text,
  state text,
  tier text,
  languages text,
  occupation text,
  income text,
  education text,
  phone text,
  media_habits text,
  shopping text,
  price_sensitivity text,
  trusts text,
  turn_offs text,
  seasonal text,
  summary text,
  unique (set_version, code)
);

-- ───────────────────────── Simulations ─────────────────────────

create table public.simulations (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null references public.brands(id) on delete cascade,
  name text not null,
  goal text not null check (goal in ('pick_winner', 'test_angle', 'test_offer', 'backtest')),
  preset text not null default 'quick' check (preset in ('quick', 'deep')),
  context jsonb not null default '{}',   -- placement, season, competitors, brand_familiarity
  status text not null default 'draft' check (status in ('draft', 'running', 'aggregating', 'done', 'failed', 'cancelled', 'capped')),
  is_demo boolean not null default true, -- true while the audience is test personas
  -- versions (gym-ready: every run is reproducible and comparable)
  engine_version text not null,
  prompt_version text not null,
  persona_set_version text not null,
  model text not null,
  agents_per_run int not null,
  repeat_runs int not null,
  cost_cap_inr numeric not null default 500,
  cost_inr numeric not null default 0,
  total_calls int not null default 0,
  done_calls int not null default 0,
  blind_pick_option_id uuid,
  blind_pick_by uuid references auth.users(id),
  blind_pick_at timestamptz,
  source text not null default 'app' check (source in ('app', 'score_api', 'admin_backtest')),
  error text,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  completed_at timestamptz
);

create table public.simulation_options (
  id uuid primary key default gen_random_uuid(),
  simulation_id uuid not null references public.simulations(id) on delete cascade,
  position int not null,
  label text not null,
  creative_id uuid references public.creatives(id) on delete set null,
  description text,
  headline text,
  primary_text text,
  offer text,
  language text,
  format text,
  tags jsonb not null default '{}',
  past_ad_id uuid references public.past_ads(id) on delete set null -- for back-tests
);

alter table public.simulations
  add constraint simulations_blind_pick_fk foreign key (blind_pick_option_id) references public.simulation_options(id) on delete set null;

-- Work queue: one row = one LLM call (one option × a batch of personas × one run)
create table public.sim_jobs (
  id uuid primary key default gen_random_uuid(),
  simulation_id uuid not null references public.simulations(id) on delete cascade,
  option_id uuid not null references public.simulation_options(id) on delete cascade,
  run_no int not null,
  persona_ids uuid[] not null,
  status text not null default 'pending' check (status in ('pending', 'working', 'done', 'failed')),
  attempts int not null default 0,
  claimed_at timestamptz,
  input_tokens int,
  output_tokens int,
  cost_inr numeric,
  error text
);
create index sim_jobs_queue on public.sim_jobs (simulation_id, status);

-- Full run logging: one row per persona reaction
create table public.sim_reactions (
  id uuid primary key default gen_random_uuid(),
  simulation_id uuid not null references public.simulations(id) on delete cascade,
  option_id uuid not null references public.simulation_options(id) on delete cascade,
  persona_id uuid not null references public.personas(id) on delete cascade,
  job_id uuid references public.sim_jobs(id) on delete set null,
  run_no int not null,
  stopped boolean not null,
  watched boolean not null,
  clicked boolean not null,
  carted boolean not null,
  bought boolean not null,
  reason text,
  raw jsonb,
  created_at timestamptz not null default now()
);
create index sim_reactions_sim on public.sim_reactions (simulation_id, option_id);

create table public.sim_results (
  id uuid primary key default gen_random_uuid(),
  simulation_id uuid not null references public.simulations(id) on delete cascade,
  option_id uuid not null references public.simulation_options(id) on delete cascade,
  rank int not null,
  n int not null,
  stop_rate numeric not null,
  watch_rate numeric not null,
  click_rate numeric not null,
  cart_rate numeric not null,
  buy_rate numeric not null,
  click_low numeric not null,   -- 90% range
  click_high numeric not null,
  score numeric not null,
  top_reasons jsonb not null default '[]',
  segments jsonb not null default '{}',
  unique (simulation_id, option_id)
);

-- Approval: editable, every change is a new row (full history)
create table public.approvals (
  id uuid primary key default gen_random_uuid(),
  simulation_id uuid not null references public.simulations(id) on delete cascade,
  version int not null,
  approved_option_ids uuid[] not null,
  note text,
  changed_by uuid references auth.users(id),
  changed_at timestamptz not null default now(),
  unique (simulation_id, version)
);

-- ───────────────────────── Ledger ─────────────────────────

create table public.ledger_entries (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null references public.brands(id) on delete cascade,
  simulation_id uuid not null references public.simulations(id) on delete cascade,
  option_id uuid not null references public.simulation_options(id) on delete cascade,
  metric text not null default 'sim_click_rate',
  predicted numeric,
  band_low numeric,
  band_high numeric,
  actual_ctr numeric,
  status text not null default 'pending' check (status in ('pending', 'hit', 'miss', 'not_enough_data')),
  is_demo boolean not null default true,
  versions jsonb not null default '{}',
  miss_cause text check (miss_cause in ('population', 'simulation', 'calibration', 'external')),
  locked_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.ledger_history (
  id uuid primary key default gen_random_uuid(),
  entry_id uuid not null references public.ledger_entries(id) on delete cascade,
  changed_by uuid references auth.users(id),
  changed_at timestamptz not null default now(),
  before jsonb,
  after jsonb
);

-- ───────────────────────── Discovery ─────────────────────────

create table public.hypotheses (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null references public.brands(id) on delete cascade,
  text text not null,
  segment text,
  angle text,
  status text not null default 'open' check (status in ('open', 'simulated', 'dropped')),
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);

-- ───────────────────────── Studio ─────────────────────────

create table public.briefs (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null references public.brands(id) on delete cascade,
  title text not null,
  from_simulation_id uuid references public.simulations(id) on delete set null,
  angle text,
  offer text,
  language text,
  format text,
  segment text,
  notes text,
  status text not null default 'draft' check (status in ('draft', 'requested', 'in_production', 'delivered')),
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);

create table public.generated_copy (
  id uuid primary key default gen_random_uuid(),
  brief_id uuid not null references public.briefs(id) on delete cascade,
  kind text not null check (kind in ('hook', 'headline', 'primary_text')),
  text text not null,
  kept boolean not null default false,
  model text,
  prompt_version text,
  created_at timestamptz not null default now()
);

create table public.production_requests (
  id uuid primary key default gen_random_uuid(),
  brief_id uuid not null references public.briefs(id) on delete cascade,
  due_date date,
  deliverables text,
  status text not null default 'requested' check (status in ('requested', 'in_production', 'delivered')),
  requested_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);

-- ───────────────────────── Deploy (micro-tests) ─────────────────────────

create table public.test_plans (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null references public.brands(id) on delete cascade,
  simulation_id uuid references public.simulations(id) on delete set null,
  name text not null,
  option_ids uuid[] not null default '{}',
  budget_per_ad_inr numeric not null default 1000,
  days int not null default 5,
  cities text,
  status text not null default 'planned' check (status in ('planned', 'live', 'done')),
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);

create table public.test_results (
  id uuid primary key default gen_random_uuid(),
  test_plan_id uuid not null references public.test_plans(id) on delete cascade,
  option_id uuid not null references public.simulation_options(id) on delete cascade,
  spend_inr numeric,
  impressions numeric,
  clicks numeric,
  ctr numeric,
  cpa_inr numeric,
  roas numeric,
  recorded_at timestamptz not null default now(),
  recorded_by uuid references auth.users(id)
);

-- ───────────────────────── Score API (gym-ready interface) ─────────────────────────

create table public.score_api_keys (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  label text not null,
  key_hash text not null unique,
  key_prefix text not null,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  revoked_at timestamptz
);

-- ───────────────────────── Helper functions ─────────────────────────

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select is_admin from public.profiles where id = auth.uid()), false);
$$;

create or replace function public.is_member(ws uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.workspace_members where workspace_id = ws and user_id = auth.uid())
      or public.is_admin();
$$;

create or replace function public.can_access_brand(b uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.brands br
    join public.workspace_members m on m.workspace_id = br.workspace_id
    where br.id = b and m.user_id = auth.uid()
  ) or public.is_admin();
$$;

create or replace function public.can_access_simulation(s uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.can_access_brand((select brand_id from public.simulations where id = s));
$$;

-- New auth user → profile, and claim any pending invites
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, full_name)
  values (new.id, new.email, coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name'))
  on conflict (id) do nothing;

  insert into public.workspace_members (workspace_id, user_id, role)
  select workspace_id, new.id, role from public.workspace_invites where lower(email) = lower(new.email)
  on conflict do nothing;
  delete from public.workspace_invites where lower(email) = lower(new.email);
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Creating a workspace makes the creator its first member
create or replace function public.create_workspace(ws_name text, creator_role public.member_role)
returns uuid language plpgsql security definer set search_path = public as $$
declare ws uuid;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  insert into public.workspaces (name, created_by) values (ws_name, auth.uid()) returning id into ws;
  insert into public.workspace_members (workspace_id, user_id, role) values (ws, auth.uid(), creator_role);
  return ws;
end;
$$;

-- ───────────────────────── Row level security ─────────────────────────

alter table public.profiles enable row level security;
alter table public.workspaces enable row level security;
alter table public.workspace_members enable row level security;
alter table public.workspace_invites enable row level security;
alter table public.brands enable row level security;
alter table public.brand_consents enable row level security;
alter table public.past_ad_imports enable row level security;
alter table public.past_ads enable row level security;
alter table public.creatives enable row level security;
alter table public.option_sets enable row level security;
alter table public.option_set_items enable row level security;
alter table public.persona_sets enable row level security;
alter table public.personas enable row level security;
alter table public.simulations enable row level security;
alter table public.simulation_options enable row level security;
alter table public.sim_jobs enable row level security;
alter table public.sim_reactions enable row level security;
alter table public.sim_results enable row level security;
alter table public.approvals enable row level security;
alter table public.ledger_entries enable row level security;
alter table public.ledger_history enable row level security;
alter table public.hypotheses enable row level security;
alter table public.briefs enable row level security;
alter table public.generated_copy enable row level security;
alter table public.production_requests enable row level security;
alter table public.test_plans enable row level security;
alter table public.test_results enable row level security;
alter table public.score_api_keys enable row level security;

create policy "own profile" on public.profiles for select using (id = auth.uid() or public.is_admin());
-- No user update policy: is_admin is set only from the SQL editor (see README).
create policy "members read profiles" on public.profiles for select using (
  exists (select 1 from public.workspace_members a join public.workspace_members b on a.workspace_id = b.workspace_id
          where a.user_id = auth.uid() and b.user_id = profiles.id));

create policy "members read workspace" on public.workspaces for select using (public.is_member(id));
create policy "members update workspace" on public.workspaces for update using (public.is_member(id));

create policy "members read members" on public.workspace_members for select using (public.is_member(workspace_id));
create policy "members manage members" on public.workspace_members for all using (public.is_member(workspace_id)) with check (public.is_member(workspace_id));
create policy "members manage invites" on public.workspace_invites for all using (public.is_member(workspace_id)) with check (public.is_member(workspace_id));

create policy "brand access" on public.brands for all using (public.is_member(workspace_id)) with check (public.is_member(workspace_id));

-- Brand-scoped tables
create policy "brand scoped" on public.brand_consents for all using (public.can_access_brand(brand_id)) with check (public.can_access_brand(brand_id));
create policy "brand scoped" on public.past_ad_imports for all using (public.can_access_brand(brand_id)) with check (public.can_access_brand(brand_id));
create policy "brand scoped" on public.past_ads for all using (public.can_access_brand(brand_id)) with check (public.can_access_brand(brand_id));
create policy "brand scoped" on public.creatives for all using (public.can_access_brand(brand_id)) with check (public.can_access_brand(brand_id));
create policy "brand scoped" on public.option_sets for all using (public.can_access_brand(brand_id)) with check (public.can_access_brand(brand_id));
create policy "brand scoped" on public.option_set_items for all
  using (public.can_access_brand((select brand_id from public.option_sets where id = option_set_id)))
  with check (public.can_access_brand((select brand_id from public.option_sets where id = option_set_id)));
create policy "brand scoped" on public.simulations for all using (public.can_access_brand(brand_id)) with check (public.can_access_brand(brand_id));
create policy "brand scoped" on public.ledger_entries for all using (public.can_access_brand(brand_id)) with check (public.can_access_brand(brand_id));
create policy "brand scoped" on public.hypotheses for all using (public.can_access_brand(brand_id)) with check (public.can_access_brand(brand_id));
create policy "brand scoped" on public.briefs for all using (public.can_access_brand(brand_id)) with check (public.can_access_brand(brand_id));
create policy "brand scoped" on public.test_plans for all using (public.can_access_brand(brand_id)) with check (public.can_access_brand(brand_id));

-- Simulation-scoped tables (engine writes with the service role)
create policy "sim scoped" on public.simulation_options for all using (public.can_access_simulation(simulation_id)) with check (public.can_access_simulation(simulation_id));
create policy "sim read" on public.sim_jobs for select using (public.can_access_simulation(simulation_id));
create policy "sim read" on public.sim_results for select using (public.can_access_simulation(simulation_id));
create policy "sim scoped" on public.approvals for all using (public.can_access_simulation(simulation_id)) with check (public.can_access_simulation(simulation_id));
-- Reactions reveal individual persona behaviour → our team only (personas are hidden from brands)
create policy "admin read reactions" on public.sim_reactions for select using (public.is_admin());

create policy "ledger history" on public.ledger_history for all
  using (public.can_access_brand((select brand_id from public.ledger_entries where id = entry_id)))
  with check (public.can_access_brand((select brand_id from public.ledger_entries where id = entry_id)));
create policy "brief scoped" on public.generated_copy for all
  using (public.can_access_brand((select brand_id from public.briefs where id = brief_id)))
  with check (public.can_access_brand((select brand_id from public.briefs where id = brief_id)));
create policy "brief scoped" on public.production_requests for all
  using (public.can_access_brand((select brand_id from public.briefs where id = brief_id)))
  with check (public.can_access_brand((select brand_id from public.briefs where id = brief_id)));
create policy "plan scoped" on public.test_results for all
  using (public.can_access_brand((select brand_id from public.test_plans where id = test_plan_id)))
  with check (public.can_access_brand((select brand_id from public.test_plans where id = test_plan_id)));

-- Personas: our team only (hidden from brands)
create policy "admin personas" on public.personas for all using (public.is_admin()) with check (public.is_admin());
create policy "admin persona sets" on public.persona_sets for all using (public.is_admin()) with check (public.is_admin());

create policy "members manage keys" on public.score_api_keys for all using (public.is_member(workspace_id)) with check (public.is_member(workspace_id));

-- ───────────────────────── Storage ─────────────────────────

insert into storage.buckets (id, name, public) values ('creatives', 'creatives', false) on conflict do nothing;

-- Path convention: creatives/{brand_id}/{file}
create policy "brand creatives read" on storage.objects for select
  using (bucket_id = 'creatives' and public.can_access_brand(((storage.foldername(name))[1])::uuid));
create policy "brand creatives write" on storage.objects for insert
  with check (bucket_id = 'creatives' and public.can_access_brand(((storage.foldername(name))[1])::uuid));
create policy "brand creatives delete" on storage.objects for delete
  using (bucket_id = 'creatives' and public.can_access_brand(((storage.foldername(name))[1])::uuid));

-- ───────────────────────── Engine helpers (service role only) ─────────────────────────

-- Claim up to n jobs for one simulation; stale "working" jobs (crashed step) are re-claimed.
create or replace function public.claim_sim_jobs(sim uuid, n int)
returns setof public.sim_jobs language sql as $$
  update public.sim_jobs set status = 'working', claimed_at = now(), attempts = attempts + 1
  where id in (
    select id from public.sim_jobs
    where simulation_id = sim
      and attempts < 3
      and (status = 'pending' or (status = 'working' and claimed_at < now() - interval '3 minutes'))
    order by run_no, id
    limit n
    for update skip locked
  )
  returning *;
$$;

create or replace function public.add_sim_progress(sim uuid, calls int, cost numeric)
returns void language sql as $$
  update public.simulations set done_calls = done_calls + calls, cost_inr = cost_inr + cost where id = sim;
$$;

revoke execute on function public.claim_sim_jobs(uuid, int) from public, anon, authenticated;
revoke execute on function public.add_sim_progress(uuid, int, numeric) from public, anon, authenticated;
grant execute on function public.claim_sim_jobs(uuid, int) to service_role;
grant execute on function public.add_sim_progress(uuid, int, numeric) to service_role;
