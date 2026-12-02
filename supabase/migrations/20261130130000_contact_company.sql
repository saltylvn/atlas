-- Referrals (lib/domain/referrals.ts, 30 Nov 2026): the company each contact works at, so a Top 10
-- job at that company can say "you know Sam there" and rank higher. Optional; blank until you add it.
-- Column only: the table's row level security policies are unchanged. Safe to run more than once.

alter table public.contacts add column if not exists company text;
