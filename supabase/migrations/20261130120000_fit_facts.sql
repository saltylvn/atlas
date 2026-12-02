-- Fit rules (lib/domain/fitRules.ts, 30 Nov 2026): what each posting names per area (operating
-- system, cloud, CRM, industry, language), read from its full description when it is found. A job
-- keeps only these facts, never the description, so your rules can be judged whenever it is shown.
-- Columns only: the tables' row level security policies are unchanged. Safe to run more than once.

alter table public.job_matches add column if not exists fit_facts jsonb;
alter table public.tech_postings add column if not exists fit_facts jsonb;
