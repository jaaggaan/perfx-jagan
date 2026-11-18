-- 18 Nov 2026 (founder): the audience must SEE the ad.
-- Videos: key frames (0s, 0.5s, 1.5s, 3s, middle, last) extracted in the browser at upload, plus optional spoken words.
alter table public.creatives
  add column if not exists frames jsonb not null default '[]',   -- [{ "path": "<brand_id>/frames/…jpg", "sec": 1.5 }]
  add column if not exists transcript text;                      -- voiceover / spoken words (optional)

-- Stage questions per viewer (react-0.6): what they noticed first, whether they understood the ad, main doubt.
-- Summarised per ad here; per-viewer answers stay in sim_reactions.raw.
alter table public.sim_results
  add column if not exists first_impression jsonb,   -- { "buckets": [{ "key": "product", "share": 0.42 }], "examples": ["…"] }
  add column if not exists understood_rate numeric;  -- share of stoppers who understood what is sold + the offer (partly = half)
