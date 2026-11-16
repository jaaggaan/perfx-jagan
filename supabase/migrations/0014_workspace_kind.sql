-- What a workspace is for (founder, 16 Nov 2026):
--   brand  = one brand's own space (one view; no "add a brand", no workspace wording)
--   agency = an agency with many client brands
--   master = the PerfX founder's own space: real brands + the sample demo brand together
alter table public.workspaces add column if not exists kind text not null default 'agency' check (kind in ('brand', 'agency', 'master'));
