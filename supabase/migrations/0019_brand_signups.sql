-- Public site: /early-access. Brands join the waitlist, apply for a free pilot, or sign a non-binding LOI online.
-- Every consent is stored as its own yes/no, together with the exact wording version they saw, a snapshot of the
-- LOI text they signed, the time, IP and browser. Written only by the server (service role).
create table if not exists public.brand_signups (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('waitlist', 'pilot', 'loi')),
  name text not null check (char_length(name) between 1 and 120),
  email text not null check (char_length(email) between 3 and 200),
  phone text check (char_length(phone) <= 30),
  title text check (char_length(title) <= 80),
  company text not null check (char_length(company) between 1 and 160),
  legal_name text check (char_length(legal_name) <= 200),
  website text check (char_length(website) <= 200),
  category text check (char_length(category) <= 60),
  ad_spend text check (char_length(ad_spend) <= 40),
  -- Pilot / LOI scope
  pilot_weeks int check (pilot_weeks between 2 and 26),
  primary_metric text check (char_length(primary_metric) <= 40),
  data_access text check (char_length(data_access) <= 40),
  start_month text check (char_length(start_month) <= 20),
  message text check (char_length(message) <= 4000),
  -- Consent: one key per checkbox, true/false, e.g. {"privacy":true,"authorised":true,"aggregate_learning":false}
  consents jsonb not null default '{}'::jsonb,
  consent_version text not null,
  -- LOI only: typed-name e-signature and the full text they agreed to
  signature_name text check (char_length(signature_name) <= 120),
  signed_text text check (char_length(signed_text) <= 20000),
  signed_at timestamptz,
  ip text check (char_length(ip) <= 64),
  user_agent text check (char_length(user_agent) <= 400),
  status text not null default 'new' check (status in ('new', 'contacted', 'pilot_signed', 'closed')),
  withdrawn_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists brand_signups_created_idx on public.brand_signups (created_at desc);
create index if not exists brand_signups_email_idx on public.brand_signups (email);

-- RLS on with no policies: browser roles can't read or write; only the service role can.
alter table public.brand_signups enable row level security;
revoke all on public.brand_signups from anon, authenticated;
grant all on public.brand_signups to service_role;
