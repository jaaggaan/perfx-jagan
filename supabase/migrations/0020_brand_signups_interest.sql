-- /early-access is now one form (22 Nov 2026): the brand picks what to start with, and can optionally sign the LOI.
-- interest: early_access | backtest | pilot. kind stays: loi if signed, else waitlist | backtest | pilot.
alter table public.brand_signups add column if not exists interest text check (interest in ('early_access', 'backtest', 'pilot'));
alter table public.brand_signups drop constraint if exists brand_signups_kind_check;
alter table public.brand_signups add constraint brand_signups_kind_check check (kind in ('waitlist', 'backtest', 'pilot', 'loi'));
