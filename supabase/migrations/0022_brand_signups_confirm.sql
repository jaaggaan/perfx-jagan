-- Email confirmation for /early-access (22 Nov 2026). A sign-up counts as a signed LOI only once the person
-- clicks the link we email them. We store only a SHA-256 hash of the link token, never the token itself.
alter table public.brand_signups add column if not exists confirm_token_hash text;
alter table public.brand_signups add column if not exists confirm_expires_at timestamptz;
alter table public.brand_signups add column if not exists confirmed_at timestamptz;
alter table public.brand_signups add column if not exists confirmed_ip text check (char_length(confirmed_ip) <= 64);
create index if not exists brand_signups_confirm_idx on public.brand_signups (confirm_token_hash);
