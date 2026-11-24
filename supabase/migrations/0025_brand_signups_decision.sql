-- Admin → Letters of intent: Accept (gives PerfX access) / Reject / Remove (24 Nov 2026).
alter table public.brand_signups drop constraint if exists brand_signups_status_check;
alter table public.brand_signups add constraint brand_signups_status_check check (status in ('new', 'contacted', 'pilot_signed', 'closed', 'accepted', 'rejected'));
alter table public.brand_signups add column if not exists decided_at timestamptz;
alter table public.brand_signups add column if not exists decided_by text check (char_length(decided_by) <= 200);
