-- The Resume Coach (29 Nov 2026): each resume keeps its latest coaching (headlines, notes, the
-- Career Map path it was coached toward), so the Resumes page shows it without calling the model
-- again. A new upload clears it. Owner-only, like the rest of the row. Additive and safe to re-run.

alter table public.resumes add column if not exists coach jsonb check (coach is null or (jsonb_typeof(coach) = 'object' and pg_column_size(coach) < 16384));
alter table public.resumes add column if not exists coached_at timestamptz;
