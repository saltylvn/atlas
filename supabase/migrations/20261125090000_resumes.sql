-- Your resumes, uploaded into Atlas as PDFs (25 Nov 2026). Atlas becomes the source of truth for
-- resumes; Notion stays a notes and planning space it can read from.
--
--   resumes   one row per label ("Master Resume" or one of your top target roles). A new upload
--             under the same label replaces the row. Holds the text read from the PDF (what the
--             Career Mentor and Ask Atlas read) and the PDF itself as base64, so it can be read
--             again later. Written from your own two-step session through /api/resumes.
--
-- Owner-only on a two-step session, like every table. Nothing here is sent anywhere.

create table if not exists public.resumes (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  label text not null check (char_length(label) between 2 and 80),
  file_name text not null check (char_length(file_name) between 1 and 120),
  pages integer not null check (pages between 1 and 50),
  chars integer not null check (chars between 0 and 40000),
  text text not null check (char_length(text) <= 40000),
  sha256 text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  pdf_base64 text not null check (char_length(pdf_base64) < 5400000),
  uploaded_at timestamptz not null default now(),
  unique (owner_id, label)
);

alter table public.resumes enable row level security;
drop policy if exists owner_all on public.resumes;
create policy owner_all on public.resumes for all to authenticated
  using (owner_id = (select auth.uid()) and (select public.is_owner_aal2()))
  with check (owner_id = (select auth.uid()) and (select public.is_owner_aal2()));
revoke all on public.resumes from anon;
grant select, insert, update, delete on public.resumes to authenticated;
