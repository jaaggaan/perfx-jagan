-- /early-access: brand or agency (22 Nov 2026). Agencies tell us how many brands / ad accounts they manage
-- and the average monthly Meta spend per account (instead of one brand's spend).
alter table public.brand_signups add column if not exists signup_as text check (signup_as in ('brand', 'agency'));
alter table public.brand_signups add column if not exists agency_accounts text check (char_length(agency_accounts) <= 40);
alter table public.brand_signups add column if not exists agency_avg_spend text check (char_length(agency_avg_spend) <= 40);
