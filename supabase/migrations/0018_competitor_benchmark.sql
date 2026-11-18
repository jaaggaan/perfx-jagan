-- 18 Nov 2026 (founder): competitor benchmarking.
-- A brand keeps a short list of competitors (name + how well-known they are), finds their live ads in Meta's
-- Ad Library website (the Ad Library API doesn't return Indian commercial ads), uploads them, and runs a fair
-- benchmark against its own ads on the same simulated people.
create table if not exists public.brand_competitors (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null references public.brands(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  familiarity text not null default 'somewhat' check (familiarity in ('well_known', 'somewhat', 'new')),
  instagram text,
  website text,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  unique (brand_id, name)
);
alter table public.brand_competitors enable row level security;
drop policy if exists "brand scoped" on public.brand_competitors;
create policy "brand scoped" on public.brand_competitors for all
  using (public.can_access_brand(brand_id)) with check (public.can_access_brand(brand_id));
create index if not exists brand_competitors_brand_idx on public.brand_competitors (brand_id);

-- Where a creative came from (e.g. the competitor's Meta Ad Library link). Kept private to the brand.
alter table public.creatives add column if not exists source_url text;

-- Competitor ads get their own status so they never show as this brand's drafts, winners or live ads
alter table public.creatives drop constraint if exists creatives_status_check;
alter table public.creatives add constraint creatives_status_check
  check (status in ('draft', 'simulated', 'live', 'winner', 'competitor'));

-- This project grants table access explicitly (see 0006)
grant select, insert, update, delete on public.brand_competitors to authenticated;
grant all on public.brand_competitors to service_role;
