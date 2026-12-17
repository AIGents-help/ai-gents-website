-- CRM layer for The Office: one profile per person/business across clients, prospects,
-- inquiries, AI Checks and subscribers. Additive only: no existing table or row changes.
-- Profiles are computed in the browser from the existing tables; these two tables only
-- store what a person decides (status override, next step, owner, notes, manual merges).

create table if not exists public.ag_crm_profile_settings(
 profile_key text primary key check (char_length(profile_key) between 3 and 200),
 status_override text check (status_override is null or status_override in ('active','prospect','past','internal')),
 next_step text check (next_step is null or char_length(next_step) <= 500),
 next_step_due date,
 owner text check (owner is null or char_length(owner) <= 200),
 notes text check (notes is null or char_length(notes) <= 5000),
 updated_by uuid default auth.uid(),
 updated_at timestamptz not null default now()
);

-- kind 'merge': record_key belongs with target_key's profile.
-- kind 'separate': never auto-match record_key with target_key ('*' = with anything).
create table if not exists public.ag_crm_links(
 id uuid primary key default gen_random_uuid(),
 record_key text not null check (char_length(record_key) between 3 and 200),
 target_key text not null check (char_length(target_key) between 1 and 200),
 kind text not null check (kind in ('merge','separate')),
 created_by uuid default auth.uid(),
 created_at timestamptz not null default now(),
 unique(record_key, target_key, kind)
);
create index if not exists ag_crm_links_target_idx on public.ag_crm_links(target_key);

alter table public.ag_crm_profile_settings enable row level security;
alter table public.ag_crm_links enable row level security;
create policy "crm settings staff only" on public.ag_crm_profile_settings
 for all to authenticated using ((select private.ag_is_staff())) with check ((select private.ag_is_staff()));
create policy "crm links staff only" on public.ag_crm_links
 for all to authenticated using ((select private.ag_is_staff())) with check ((select private.ag_is_staff()));
revoke all on public.ag_crm_profile_settings from anon;
revoke all on public.ag_crm_links from anon;
comment on table public.ag_crm_profile_settings is 'Office CRM: per-profile status override, next step, owner and notes. profile_key = table:id of the profile''s main record. Staff only.';
comment on table public.ag_crm_links is 'Office CRM manual matching: merge = record belongs with target''s profile; separate = do not auto-match (target * = with anything). Staff only.';
