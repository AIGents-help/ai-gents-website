-- What a task involves: the standard text per service step (edited on the Service menu), and a
-- task's own text for tasks that are not from a service step. Special instructions stay in notes.
alter table public.ag_service_steps add column if not exists details text check (details is null or char_length(details) <= 2000);
alter table public.ag_client_checklist_items add column if not exists details text check (details is null or char_length(details) <= 2000);
