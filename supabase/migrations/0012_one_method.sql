-- 0012: one audience method. Hand-written test personas are archived (kept, not used in runs).
alter table public.personas drop constraint if exists personas_pool_status_check;
alter table public.personas add constraint personas_pool_status_check check (pool_status in ('provisional', 'active', 'rejected', 'archived'));
update public.personas set pool_status = 'archived' where code like 'TP-%' and pool_status = 'active';
-- Starter seed: open consumer and open business audiences, built straight away by the background agent
insert into public.segment_demand (segment_key, target, persona_type, requests) values
  ('seed:b2c-open', '{"customer_type":"b2c"}', 'b2c', 1000),
  ('seed:b2b-open', '{"customer_type":"b2b"}', 'b2b', 999)
on conflict (segment_key) do nothing;
