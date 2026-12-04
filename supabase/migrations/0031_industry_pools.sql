-- 0031 (4 Dec 2026): industry audience pools. First pool: real estate (people in the market for property).
-- Same method as the general pool (data skeleton → LLM life story → quality gate), kept apart so pools never mix.
alter table public.personas
  add column if not exists industry_pool text,                                  -- null = general pool; 'real_estate'
  add column if not exists industry_profile jsonb;                              -- RE facts (segment, consideration set, budget…) + RE answers

alter table public.personas drop constraint if exists personas_industry_pool_check;
alter table public.personas add constraint personas_industry_pool_check check (industry_pool is null or industry_pool in ('real_estate'));

create index if not exists personas_industry_pool on public.personas (set_version, industry_pool, persona_type);

-- Starter seed: 1,000 real-estate people, built straight away by the background agent (topup.ts, RE_SEED_SIZE)
insert into public.segment_demand (segment_key, target, persona_type, requests) values
  ('seed:re-open', '{"customer_type":"b2c","industry":"real_estate"}', 'b2c', 998)
on conflict (segment_key) do nothing;
