-- 0036 (29 Dec 2026): slim input for opinion cards. NOT APPLIED: paste into the Supabase SQL editor (shared database).
-- One row per person with only the 32 fields the opinion builder needs, instead of the whole profile:
-- 8 basic facts + nature card (8) + the person's own sector answers (6) + 10 of the 48 parameters.
-- Real-estate people get their property facts (industry_profile) in place of sector answers.
-- security_invoker: the view follows the personas table's own access rules; service role only.

create or replace view public.persona_opinion_input with (security_invoker = true) as
select
  p.id,
  p.code,
  p.set_version,
  p.industry_pool,
  p.primary_sector_id,
  s.key as primary_sector,
  p.age, p.gender, p.occupation, p.city, p.tier, p.income, p.languages, p.price_sensitivity,
  p.profile -> 'nature' as nature,
  case when s.key is not null and s.key not in ('general', 'real_estate') then p.profile -> ('sector_' || s.key) end as sector_answers,
  case when p.industry_pool = 'real_estate' then p.industry_profile end as property,
  p.profile ->> 'price_band' as price_band,
  p.profile ->> 'payment' as payment,
  p.profile ->> 'offer_response' as offer_response,
  p.profile ->> 'worries' as worries,
  p.profile ->> 'objections' as objections,
  p.profile ->> 'pre_purchase_questions' as pre_purchase_questions,
  p.profile ->> 'influencers' as influencers,
  p.profile ->> 'brands_liked' as brands_liked,
  p.profile ->> 'ad_tone' as ad_tone,
  p.profile ->> 'ad_language_script' as ad_language_script,
  (p.profile -> 'opinions') is not null as has_opinions
from public.personas p
left join public.sectors s on s.id = p.primary_sector_id
where p.persona_type = 'b2c' and coalesce(p.pool_status, '') not in ('rejected', 'archived');

revoke all on public.persona_opinion_input from public, anon, authenticated;
grant select on public.persona_opinion_input to service_role;
