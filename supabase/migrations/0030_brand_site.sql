-- Brand website reading (1 Dec 2026): what the brand sells, learnt from its own site.
alter table public.brands add column if not exists about text;
alter table public.brands add column if not exists site_meta jsonb not null default '{}';  -- {url, source, fetched_at, count, price_range, cost_inr, error?}
