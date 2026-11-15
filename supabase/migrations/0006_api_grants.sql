-- Data API access (15 Nov 2026). The project was created with "Automatically expose new tables" OFF
-- (Supabase's recommended setting), so access is granted explicitly here:
-- signed-in users get table access (row-level security still decides which rows),
-- signed-out visitors (anon) get nothing, the server (service_role) gets everything.
grant usage on schema public to authenticated, service_role;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant all on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to authenticated, service_role;
revoke all on all tables in schema public from anon;
