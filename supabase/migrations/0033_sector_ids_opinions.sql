-- 0033: sector IDs and an opinion table (15 Dec 2026). Founder: every person filed under numbered sectors, and their
-- opinions stored by numbered category, so a run fetches "real-estate buyers' price + proof opinions" with one
-- indexed query instead of reading whole profiles.

-- Sectors, numbered. 0 = general (relevant to no sector). Keys match src/lib/personas/sectors.ts.
create table if not exists public.sectors (
  id smallint primary key,
  key text unique not null,
  label text not null
);
insert into public.sectors (id, key, label) values
  (0, 'general', 'General'),
  (1, 'fashion', 'Fashion'),
  (2, 'beauty_personal_care', 'Beauty & personal care'),
  (3, 'fmcg_grocery', 'FMCG & grocery'),
  (4, 'food_beverage', 'Food & beverage'),
  (5, 'electronics', 'Electronics'),
  (6, 'home_kitchen', 'Home & kitchen'),
  (7, 'health_fitness', 'Health & fitness'),
  (8, 'education', 'Education'),
  (9, 'finance', 'Finance'),
  (10, 'travel', 'Travel'),
  (11, 'auto', 'Auto'),
  (12, 'real_estate', 'Real estate')
on conflict (id) do update set key = excluded.key, label = excluded.label;
alter table public.sectors enable row level security;
drop policy if exists "sectors readable" on public.sectors;
create policy "sectors readable" on public.sectors for select using (true);

-- Each person: every sector they're relevant to, and their main one
alter table public.personas add column if not exists sector_ids smallint[] not null default '{}';
alter table public.personas add column if not exists primary_sector_id smallint references public.sectors (id);
create index if not exists personas_sector_ids_idx on public.personas using gin (sector_ids);
create index if not exists personas_primary_sector_idx on public.personas (primary_sector_id);

-- Opinion categories, numbered per sector: sector id × 100 + n (real estate = 1201–1210)
create table if not exists public.opinion_categories (
  id smallint primary key,
  sector_id smallint not null references public.sectors (id),
  key text not null,
  label text not null,
  unique (sector_id, key)
);
insert into public.opinion_categories (id, sector_id, key, label) values
  (1201, 12, 'location', 'Location'),
  (1202, 12, 'price', 'Price'),
  (1203, 12, 'payment', 'Payment & loans'),
  (1204, 12, 'builder_trust', 'Builder trust'),
  (1205, 12, 'possession', 'Possession'),
  (1206, 12, 'home', 'The home'),
  (1207, 12, 'offers', 'Offers'),
  (1208, 12, 'proof', 'Proof'),
  (1209, 12, 'ad_style', 'Ad style'),
  (1210, 12, 'action', 'What they do next')
on conflict (id) do update set sector_id = excluded.sector_id, key = excluded.key, label = excluded.label;
alter table public.opinion_categories enable row level security;
drop policy if exists "opinion categories readable" on public.opinion_categories;
create policy "opinion categories readable" on public.opinion_categories for select using (true);

-- One row per opinion. Service role only (written and read by the engine).
create table if not exists public.persona_opinions (
  persona_id uuid not null references public.personas (id) on delete cascade,
  category_id smallint not null references public.opinion_categories (id),
  position smallint not null,
  opinion text not null,
  version text not null,
  created_at timestamptz not null default now(),
  primary key (persona_id, category_id, position)
);
create index if not exists persona_opinions_category_idx on public.persona_opinions (category_id);
alter table public.persona_opinions enable row level security;

-- New tables are no longer granted to the API roles automatically: grant them explicitly
grant select on public.sectors, public.opinion_categories to anon, authenticated;
grant all on public.sectors, public.opinion_categories, public.persona_opinions to service_role;
