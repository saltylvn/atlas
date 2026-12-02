-- Keep every job posting (owner's decision, 29 Nov 2026): the jobs the Scout collects stay in
-- the database for data and market analysis, as far back as they go. The app no longer deletes
-- tech_postings after 60 days (lib/agents/scout.ts), and retention no longer deletes
-- market_postings. A posting is about 0.9 KB: roughly 70 MB a year at today's pace, inside the
-- free tier.
--
--   job_title_counts(since)  jobs per exact title first seen on or after a day, with the first
--                            day seen, for your own rows (security invoker: RLS applies). Target
--                            Roles counts each job title and role from it.
--
-- Additive and safe to re-run: create or replace.

create or replace function public.job_title_counts(since date)
returns table (title text, n bigint, first_seen date)
language sql
stable
security invoker
set search_path = ''
as $$
  select p.title, count(*)::bigint as n, min(p.first_seen) as first_seen
  from public.tech_postings p
  where p.owner_id = (select auth.uid()) and p.first_seen >= since
  group by p.title;
$$;
revoke all on function public.job_title_counts(date) from public, anon;
grant execute on function public.job_title_counts(date) to authenticated;

-- Retention, restated whole without the market_postings line: job postings are kept.
create or replace function private.prune()
returns void
language sql
security definer
set search_path = ''
as $$
  select set_config('atlas.retention', 'on', true);
  delete from public.audit_events where at < now() - interval '365 days';
  delete from public.inbox_items where received_at < now() - interval '30 days';
  delete from public.agent_runs where at < now() - interval '180 days';
  delete from public.job_matches where shown_on < current_date - 120 and status in ('new', 'dismissed') and rating = 0;
  delete from public.ai_usage where at < now() - interval '90 days';
  delete from public.market_reports where for_date < current_date - 180;
  delete from public.mentor_insights where created_at < now() - interval '180 days';
  delete from public.role_proposals where created_at < now() - interval '365 days';
  delete from public.qa_reports where for_date < current_date - 365;
  delete from public.role_profiles where for_week < current_date - 60;
  delete from public.role_skill_stats where for_date < current_date - 730;
  delete from public.role_descriptions where created_at < now() - interval '400 days';
  select set_config('atlas.retention', '', true);
$$;
revoke execute on function private.prune() from public, anon, authenticated;
