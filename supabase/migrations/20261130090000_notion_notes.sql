-- Your Notion notes in Ask Atlas (29 Nov 2026): a new kind of passage, 'note', for the
-- brainstorming, planning, project and build-approach pages you list on Connectors.
-- Read-only from Notion; the passages live in knowledge_chunks like every other source, under
-- the same row-level security (owner only). No new table.

alter table public.knowledge_chunks drop constraint knowledge_chunks_source_check;
alter table public.knowledge_chunks add constraint knowledge_chunks_source_check
  check (source in ('brief', 'email', 'person', 'task', 'goal', 'project', 'application', 'job', 'renewal', 'resume', 'note'));
