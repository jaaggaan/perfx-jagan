-- Background simulation runs: Supabase calls the app every minute.
-- Run once in the Supabase SQL editor AFTER the app is deployed.
--
-- Step 1 (secret stays encrypted, never typed into SQL):
--   Supabase dashboard -> Integrations -> Vault -> Add new secret
--   Name: perfx_cron_secret   Value: same as CRON_SECRET in Vercel
-- Step 2: replace YOUR-APP-URL below, then run this file.

create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.schedule(
  'perfx-run-simulations',
  '* * * * *',
  $$
  select net.http_post(
    url := 'https://YOUR-APP-URL/api/cron/step',
    headers := jsonb_build_object(
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'perfx_cron_secret'),
      'Content-Type', 'application/json'),
    body := '{}'::jsonb,
    timeout_milliseconds := 60000
  );
  $$
);

-- To stop it:  select cron.unschedule('perfx-run-simulations');
-- To check it: select * from cron.job_run_details order by start_time desc limit 10;
