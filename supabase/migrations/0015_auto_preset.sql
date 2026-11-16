-- Auto sample size (founder, 16 Nov 2026): start at 200, add people until the winner is clear (up to 1,000).
alter table public.simulations drop constraint if exists simulations_preset_check;
alter table public.simulations add constraint simulations_preset_check check (preset in ('auto', 'quick', 'deep'));
