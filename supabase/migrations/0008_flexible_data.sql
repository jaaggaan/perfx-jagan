-- 0008: Brands can dump any past-ad data (any export level, any columns, CSV or Excel),
-- and PerfX can pull ads + results straight from Meta once connected. (16 Nov 2026)

alter table public.past_ads
  add column if not exists level text not null default 'ad' check (level in ('ad', 'adset', 'campaign')),
  add column if not exists adset_name text,
  add column if not exists results numeric,
  add column if not exists result_type text,
  add column if not exists source text not null default 'file' check (source in ('file', 'meta')),
  add column if not exists meta_ad_id text,
  add column if not exists raw jsonb not null default '{}';
create unique index if not exists past_ads_meta_unique on public.past_ads (brand_id, meta_ad_id, start_date) where meta_ad_id is not null;

alter table public.past_ad_imports
  add column if not exists source text not null default 'file',
  add column if not exists levels jsonb not null default '{}';

alter table public.creatives
  add column if not exists source text not null default 'upload' check (source in ('upload', 'meta')),
  add column if not exists meta_ad_id text;
create unique index if not exists creatives_meta_unique on public.creatives (brand_id, meta_ad_id) where meta_ad_id is not null;
