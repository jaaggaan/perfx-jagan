-- /early-access: independent consultants / freelancers who run ads for several brands can sign too (24 Nov 2026).
alter table public.brand_signups drop constraint if exists brand_signups_signup_as_check;
alter table public.brand_signups add constraint brand_signups_signup_as_check check (signup_as in ('brand', 'agency', 'freelancer'));
