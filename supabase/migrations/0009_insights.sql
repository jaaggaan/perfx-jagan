-- 0009: AI analysis of a brand's past performance (16 Nov 2026)
create table if not exists public.brand_insights (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null references public.brands(id) on delete cascade,
  content jsonb not null,            -- {headline, findings[], winners[], losers[], recommendations[], tests[]}
  rows_used int not null default 0,
  model text,
  prompt_version text,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);
alter table public.brand_insights enable row level security;
create policy "brand scoped" on public.brand_insights for all using (public.can_access_brand(brand_id)) with check (public.can_access_brand(brand_id));
grant select, insert, delete on public.brand_insights to authenticated;
grant all on public.brand_insights to service_role;
create index if not exists brand_insights_brand on public.brand_insights (brand_id, created_at desc);
