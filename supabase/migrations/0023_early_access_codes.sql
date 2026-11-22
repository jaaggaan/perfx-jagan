-- /early-access: the email is confirmed with a 6-digit code inside the form, before submit (22 Nov 2026).
-- Only a SHA-256 hash of email + code is stored. Codes last 10 minutes and allow 5 tries.
create table if not exists public.early_access_codes (
  id uuid primary key default gen_random_uuid(),
  email text not null check (char_length(email) between 3 and 200),
  code_hash text not null,
  attempts int not null default 0,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index if not exists early_access_codes_email_idx on public.early_access_codes (email, created_at desc);
alter table public.early_access_codes enable row level security;
revoke all on public.early_access_codes from anon, authenticated;
grant all on public.early_access_codes to service_role;
