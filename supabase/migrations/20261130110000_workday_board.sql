-- The watchlist can follow Workday career sites, where most large Salt Lake City employers post
-- (lib/domain/workday.ts). A Workday slug has its own shape, "tenant.wdN/site" (e.g. "wgu.wd5/external"),
-- so the board and slug checks on job_watches change. No row, column or policy does.
-- Safe to run more than once.

-- Drop the old checks on the board and slug columns by what they check, whatever Postgres named them.
do $$
declare
  c record;
begin
  for c in
    select conname
    from pg_constraint
    where conrelid = 'public.job_watches'::regclass
      and contype = 'c'
      and (pg_get_constraintdef(oid) like '%board%' or pg_get_constraintdef(oid) like '%slug%')
  loop
    execute format('alter table public.job_watches drop constraint %I', c.conname);
  end loop;
end
$$;

alter table public.job_watches
  add constraint job_watches_board_check
  check (board in ('greenhouse', 'lever', 'ashby', 'smartrecruiters', 'workable', 'recruitee', 'bamboohr', 'applicantpro', 'workday'));

alter table public.job_watches
  add constraint job_watches_slug_check
  check (
    slug ~ '^[a-z0-9][a-z0-9-]{0,62}$'
    or (board = 'workday' and slug ~ '^[a-z0-9][a-z0-9-]{0,40}\.wd[0-9]{1,3}/[a-z0-9_-]{1,60}$')
  );
