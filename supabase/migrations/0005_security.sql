-- PerfX security hardening (15 Nov 2026)

-- 1. Security-definer functions: nobody signed-out (anon) may call them; signed-in users only where needed.
do $$
declare f record;
begin
  for f in
    select p.oid::regprocedure as sig, p.proname
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prosecdef
  loop
    execute format('revoke execute on function %s from public, anon', f.sig);
    -- RLS policies and the app call these as a signed-in user; the trigger and engine functions stay private.
    if f.proname not in ('handle_new_user', 'claim_sim_jobs', 'add_sim_progress') then
      execute format('grant execute on function %s to authenticated', f.sig);
    end if;
    execute format('grant execute on function %s to service_role', f.sig);
  end loop;
end $$;

-- The new-user trigger runs on its own; nobody calls it directly.
revoke execute on function public.handle_new_user() from authenticated;

-- 2. Share links expire (default 30 days); the public page checks this.
alter table public.simulations add column if not exists share_expires_at timestamptz;

-- 3. Daily AI spend per workspace (for the spend ceiling).
create or replace function public.workspace_spend_since(ws uuid, since timestamptz)
returns numeric language sql stable security definer set search_path = public as $$
  select coalesce(sum(s.cost_inr), 0)
  from public.simulations s join public.brands b on b.id = s.brand_id
  where b.workspace_id = ws and s.created_at >= since;
$$;
revoke execute on function public.workspace_spend_since(uuid, timestamptz) from public, anon, authenticated;
grant execute on function public.workspace_spend_since(uuid, timestamptz) to service_role;
