-- 0032: cache which sectors a person is relevant to (9 Dec 2026). sectorScore() used to be recomputed from raw
-- profile/interest text on every matching step, for every candidate in the pool (tens of thousands of people) --
-- expensive and repeated for no reason, since nothing that feeds it changes after a person is built. Storing the
-- answer once (as an array, since a person can be relevant to more than one sector) lets matching read it
-- directly, and a GIN index lets future queries filter by sector in the database instead of fetching everyone.
alter table public.personas add column if not exists relevant_sectors text[] not null default '{}';
create index if not exists personas_relevant_sectors_idx on public.personas using gin (relevant_sectors);
