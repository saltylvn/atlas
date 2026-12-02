-- Personal growth on the Growth tab (owner's design, 29 Nov 2026): a few light tools beside the
-- career focus. Career stays the main driver; these help with habits and optimization.
--
--   growth_items   one row per weekly focus habit, book or podcast.
--                  habit:   week_of is the Monday of its week; checked holds the days you ticked.
--                  book, podcast: status reading (or listening), next, or done; focus marks the one
--                  of the week; note holds the author or the show.
--   learning       a new life area for tasks and goals (reading, podcasts, courses).
--
-- Owner-only on a two-step session, like every table. Nothing here is sent anywhere.

create table if not exists public.growth_items (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null check (kind in ('habit', 'book', 'podcast')),
  title text not null check (char_length(title) between 1 and 200),
  note text not null default '' check (char_length(note) <= 200),
  status text not null default 'active' check (status in ('active', 'next', 'done')),
  focus boolean not null default false,
  week_of date,
  checked date[] not null default '{}' check (cardinality(checked) <= 7),
  created_at timestamptz not null default now(),
  check (kind <> 'habit' or week_of is not null)
);

create index if not exists growth_items_owner_kind on public.growth_items (owner_id, kind, created_at);

alter table public.growth_items enable row level security;
drop policy if exists owner_all on public.growth_items;
create policy owner_all on public.growth_items for all to authenticated
  using (owner_id = (select auth.uid()) and (select public.is_owner_aal2()))
  with check (owner_id = (select auth.uid()) and (select public.is_owner_aal2()));
revoke all on public.growth_items from anon;
grant select, insert, update, delete on public.growth_items to authenticated;

-- Learning joins the life areas for tasks and goals.
alter table public.tasks drop constraint if exists tasks_area_check;
alter table public.tasks add constraint tasks_area_check
  check (area in ('work', 'career', 'learning', 'family', 'health', 'home', 'finance', 'personal'));
alter table public.goals drop constraint if exists goals_area_check;
alter table public.goals add constraint goals_area_check
  check (area in ('work', 'career', 'learning', 'family', 'health', 'home', 'finance', 'personal'));
