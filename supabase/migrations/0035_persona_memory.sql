-- 0035 (23 Dec 2026): persona brain (memory). NOT APPLIED: needs founder OK (shared database).
-- Barriers (founder rules): company (workspace), sector, and ad. Memory is read only with all three keys.
-- Back-tests never write or read memory (enforced in app code: src/lib/memory/barrier.ts).

create table if not exists public.persona_memory (
  persona_id uuid not null references public.personas (id) on delete cascade,
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  sector_id smallint not null references public.sectors (id),
  ad_key text not null check (ad_key ~ '^[0-9a-f]{64}$'),
  opinion text not null check (char_length(opinion) <= 300),
  reaction jsonb not null default '{}',
  simulation_id uuid references public.simulations (id) on delete set null,
  option_id uuid references public.simulation_options (id) on delete set null,
  engine_version text not null,
  prompt_version text not null,
  created_at timestamptz not null default now(),
  primary key (workspace_id, sector_id, ad_key, persona_id)
);

-- Service role only. RLS on, no policies: nobody reads or writes through the public API.
alter table public.persona_memory enable row level security;
revoke all on public.persona_memory from public, anon, authenticated;
grant select, insert, update, delete on public.persona_memory to service_role;

-- The only read path. Requires all three keys; a null key returns nothing.
create or replace function public.persona_memory_read(ws uuid, sector smallint, ad text, who uuid[])
returns setof public.persona_memory language sql stable as $$
  select * from public.persona_memory
  where ws is not null and sector is not null and ad is not null
    and workspace_id = ws and sector_id = sector and ad_key = ad
    and persona_id = any (who);
$$;
revoke execute on function public.persona_memory_read(uuid, smallint, text, uuid[]) from public, anon, authenticated;
grant execute on function public.persona_memory_read(uuid, smallint, text, uuid[]) to service_role;
