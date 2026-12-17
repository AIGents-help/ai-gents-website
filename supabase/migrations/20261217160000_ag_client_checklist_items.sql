-- Per-client checklist (done vs to-do) shown on each client profile in The Office.
-- Printable as a client sign-off / receipt. Staff only. Additive: no existing table changes.
create table if not exists public.ag_client_checklist_items(
 id uuid primary key default gen_random_uuid(),
 client_id uuid not null references public.ag_clients(id) on delete cascade,
 service text not null default 'General' check (char_length(service) between 1 and 120),
 title text not null check (char_length(title) between 1 and 300),
 notes text check (notes is null or char_length(notes) <= 2000),
 sort_order integer not null default 0,
 done_at timestamptz,
 done_by uuid,
 created_by uuid default auth.uid(),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create index if not exists ag_client_checklist_items_client_idx on public.ag_client_checklist_items(client_id, sort_order);
alter table public.ag_client_checklist_items enable row level security;
create policy "checklist staff only" on public.ag_client_checklist_items
 for all to authenticated
 using ((select private.ag_is_staff()))
 with check ((select private.ag_is_staff()));
revoke all on public.ag_client_checklist_items from anon;
comment on table public.ag_client_checklist_items is 'Client profile checklist (Office > Clients). done_at null = to do. Printable as a client sign-off/receipt. Staff only.';
