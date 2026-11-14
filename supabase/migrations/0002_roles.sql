-- PerfX: enforce role permissions in the database (matches src/lib/permissions.ts)
-- Run after 0001_init.sql.

create or replace function public.has_ws_role(ws uuid, roles text[]) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.workspace_members where workspace_id = ws and user_id = auth.uid() and role::text = any(roles))
      or public.is_admin();
$$;

create or replace function public.has_brand_role(b uuid, roles text[]) returns boolean
language sql stable security definer set search_path = public as $$
  select public.has_ws_role((select workspace_id from public.brands where id = b), roles);
$$;

create or replace function public.has_sim_role(s uuid, roles text[]) returns boolean
language sql stable security definer set search_path = public as $$
  select public.has_brand_role((select brand_id from public.simulations where id = s), roles);
$$;

-- Role groups
-- ALL = every role · OPS = founder, performance marketer, strategist · F = founder only

-- Team
drop policy "members manage members" on public.workspace_members;
create policy "founder manages members" on public.workspace_members for all
  using (public.has_ws_role(workspace_id, array['founder_cmo'])) with check (public.has_ws_role(workspace_id, array['founder_cmo']));
drop policy "members manage invites" on public.workspace_invites;
create policy "members read invites" on public.workspace_invites for select using (public.is_member(workspace_id));
create policy "founder manages invites" on public.workspace_invites for all
  using (public.has_ws_role(workspace_id, array['founder_cmo'])) with check (public.has_ws_role(workspace_id, array['founder_cmo']));
drop policy "members update workspace" on public.workspaces;
create policy "founder updates workspace" on public.workspaces for update using (public.has_ws_role(id, array['founder_cmo']));

-- Brands
drop policy "brand access" on public.brands;
create policy "members read brands" on public.brands for select using (public.is_member(workspace_id));
create policy "ops create brands" on public.brands for insert with check (public.has_ws_role(workspace_id, array['founder_cmo','performance_marketer','agency_strategist']));
create policy "ops edit brands" on public.brands for update using (public.has_ws_role(workspace_id, array['founder_cmo','performance_marketer','agency_strategist']));
create policy "founder deletes brands" on public.brands for delete using (public.has_ws_role(workspace_id, array['founder_cmo']));

-- Consent: founder only
drop policy "brand scoped" on public.brand_consents;
create policy "members read consent" on public.brand_consents for select using (public.can_access_brand(brand_id));
create policy "founder manages consent" on public.brand_consents for all
  using (public.has_brand_role(brand_id, array['founder_cmo'])) with check (public.has_brand_role(brand_id, array['founder_cmo']));

-- Past ads: OPS upload, founder deletes
drop policy "brand scoped" on public.past_ad_imports;
create policy "members read imports" on public.past_ad_imports for select using (public.can_access_brand(brand_id));
create policy "ops add imports" on public.past_ad_imports for insert with check (public.has_brand_role(brand_id, array['founder_cmo','performance_marketer','agency_strategist']));
create policy "founder deletes imports" on public.past_ad_imports for delete using (public.has_brand_role(brand_id, array['founder_cmo']));

drop policy "brand scoped" on public.past_ads;
create policy "members read past ads" on public.past_ads for select using (public.can_access_brand(brand_id));
create policy "ops add past ads" on public.past_ads for insert with check (public.has_brand_role(brand_id, array['founder_cmo','performance_marketer','agency_strategist']));
create policy "ops update past ads" on public.past_ads for update using (public.has_brand_role(brand_id, array['founder_cmo','performance_marketer','agency_strategist']));
create policy "founder deletes past ads" on public.past_ads for delete using (public.has_brand_role(brand_id, array['founder_cmo']));

-- Simulations: OPS run and cancel; blind pick for everyone via set_blind_pick()
drop policy "brand scoped" on public.simulations;
create policy "members read simulations" on public.simulations for select using (public.can_access_brand(brand_id));
create policy "ops create simulations" on public.simulations for insert with check (public.has_brand_role(brand_id, array['founder_cmo','performance_marketer','agency_strategist']));
create policy "ops update simulations" on public.simulations for update using (public.has_brand_role(brand_id, array['founder_cmo','performance_marketer','agency_strategist']));

drop policy "sim scoped" on public.simulation_options;
create policy "members read options" on public.simulation_options for select using (public.can_access_simulation(simulation_id));
create policy "ops write options" on public.simulation_options for insert with check (public.has_sim_role(simulation_id, array['founder_cmo','performance_marketer','agency_strategist']));

create or replace function public.set_blind_pick(sim uuid, option uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.can_access_simulation(sim) then raise exception 'not allowed'; end if;
  if option is not null and not exists (select 1 from public.simulation_options where id = option and simulation_id = sim) then
    raise exception 'option not in this simulation';
  end if;
  update public.simulations set blind_pick_option_id = option, blind_pick_by = auth.uid(), blind_pick_at = now()
  where id = sim and blind_pick_at is null;
end;
$$;

-- Approvals: OPS
drop policy "sim scoped" on public.approvals;
create policy "members read approvals" on public.approvals for select using (public.can_access_simulation(simulation_id));
create policy "ops approve" on public.approvals for insert with check (public.has_sim_role(simulation_id, array['founder_cmo','performance_marketer','agency_strategist']));

-- Ledger: OPS edit
drop policy "brand scoped" on public.ledger_entries;
create policy "members read ledger" on public.ledger_entries for select using (public.can_access_brand(brand_id));
create policy "ops write ledger" on public.ledger_entries for all
  using (public.has_brand_role(brand_id, array['founder_cmo','performance_marketer','agency_strategist']))
  with check (public.has_brand_role(brand_id, array['founder_cmo','performance_marketer','agency_strategist']));
drop policy "ledger history" on public.ledger_history;
create policy "members read ledger history" on public.ledger_history for select
  using (public.can_access_brand((select brand_id from public.ledger_entries where id = entry_id)));
create policy "ops add ledger history" on public.ledger_history for insert
  with check (public.has_brand_role((select brand_id from public.ledger_entries where id = entry_id), array['founder_cmo','performance_marketer','agency_strategist']));

-- Deploy: OPS
drop policy "brand scoped" on public.test_plans;
create policy "members read plans" on public.test_plans for select using (public.can_access_brand(brand_id));
create policy "ops write plans" on public.test_plans for all
  using (public.has_brand_role(brand_id, array['founder_cmo','performance_marketer','agency_strategist']))
  with check (public.has_brand_role(brand_id, array['founder_cmo','performance_marketer','agency_strategist']));
drop policy "plan scoped" on public.test_results;
create policy "members read results" on public.test_results for select
  using (public.can_access_brand((select brand_id from public.test_plans where id = test_plan_id)));
create policy "ops write results" on public.test_results for insert
  with check (public.has_brand_role((select brand_id from public.test_plans where id = test_plan_id), array['founder_cmo','performance_marketer','agency_strategist']));

-- API keys: founder + strategist
drop policy "members manage keys" on public.score_api_keys;
create policy "founder strategist manage keys" on public.score_api_keys for all
  using (public.has_ws_role(workspace_id, array['founder_cmo','agency_strategist']))
  with check (public.has_ws_role(workspace_id, array['founder_cmo','agency_strategist']));

-- Creatives, option sets, hypotheses, studio (briefs, copy, production requests): all roles (unchanged)
