-- Video motion note (17 Dec 2026): measured in the browser from the video's frames (cuts, still and moving seconds).
-- Read by the ad reader with the key frames. Nullable: older videos keep working without it.
alter table public.creatives add column if not exists motion text;
