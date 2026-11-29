-- 0029: Pause / resume / stop early (29 Nov 2026). A paused run keeps its queued jobs; nothing runs or
-- costs AI credits until it is resumed. "Stop and see results" ranks the reactions collected so far.
alter table public.simulations drop constraint if exists simulations_status_check;
alter table public.simulations add constraint simulations_status_check
  check (status in ('draft', 'preparing', 'running', 'paused', 'aggregating', 'diagnosing', 'done', 'failed', 'cancelled', 'capped'));
alter table public.simulations add column if not exists paused_from text;
