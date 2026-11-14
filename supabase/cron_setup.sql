-- Background simulation runs: Supabase calls the app every minute.
-- Run once in the Supabase SQL editor AFTER the app is deployed.
-- Replace YOUR-APP-URL and YOUR_CRON_SECRET (same value as the CRON_SECRET env var in Vercel).

create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.schedule(
  'perfx-run-simulations',
  '* * * * *',
  $$
  select net.http_post(
    url := 'https://YOUR-APP-URL/api/cron/step',
    headers := jsonb_build_object('Authorization', 'Bearer YOUR_CRON_SECRET', 'Content-Type', 'application/json'),
    body := '{}'::jsonb,
    timeout_milliseconds := 60000
  );
  $$
);

-- To stop it:  select cron.unschedule('perfx-run-simulations');
-- To check it: select * from cron.job_run_details order by start_time desc limit 10;
