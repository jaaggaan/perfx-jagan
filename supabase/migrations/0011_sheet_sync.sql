-- 0011: track which personas are already in the PerfX Master Sheet ("Test Personas" tab)
alter table public.personas add column if not exists sheet_synced_at timestamptz;
-- The 100 hand-filled TP-xxx personas are already in the sheet
update public.personas set sheet_synced_at = now() where code like 'TP-%' and sheet_synced_at is null;
