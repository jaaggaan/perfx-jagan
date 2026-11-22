-- /early-access simplified (22 Nov 2026): one dropdown — early access / early access + back-test / sign LOI.
alter table public.brand_signups drop constraint if exists brand_signups_interest_check;
alter table public.brand_signups add constraint brand_signups_interest_check check (interest in ('early_access', 'backtest', 'pilot', 'loi'));
