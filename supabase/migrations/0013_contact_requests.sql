-- Public site: "Book a demo / contact us" form. Written only by the server (service role).
create table if not exists public.contact_requests (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 120),
  email text not null check (char_length(email) between 3 and 200),
  company text check (char_length(company) <= 160),
  role text check (char_length(role) <= 80),
  ad_spend text check (char_length(ad_spend) <= 40),
  topic text check (char_length(topic) <= 40),
  message text check (char_length(message) <= 4000),
  status text not null default 'new' check (status in ('new', 'contacted', 'closed')),
  created_at timestamptz not null default now()
);
create index if not exists contact_requests_created_idx on public.contact_requests (created_at desc);

-- RLS on with no policies: the browser roles can't read or write it; only the service role can.
alter table public.contact_requests enable row level security;
revoke all on public.contact_requests from anon, authenticated;
grant all on public.contact_requests to service_role;
