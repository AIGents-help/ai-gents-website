-- Office CRM: staff-only documents on every profile, an "Our brand" status,
-- and category / "our brand" fields for sorting and filtering. Additive only.

-- Documents are stored in the row (bytea, up to 10 MB each) so they stay staff-only
-- under the same RLS as the rest of the CRM. Clients never see this table.
create table if not exists public.ag_crm_documents(
 id uuid primary key default gen_random_uuid(),
 profile_key text not null check (char_length(profile_key) between 3 and 200),
 file_name text not null check (char_length(file_name) between 1 and 255),
 content_type text not null default 'application/octet-stream' check (char_length(content_type) <= 150),
 size_bytes integer not null check (size_bytes between 1 and 10485760),
 content bytea not null,
 notes text check (notes is null or char_length(notes) <= 1000),
 uploaded_by uuid default auth.uid(),
 created_at timestamptz not null default now()
);
create index if not exists ag_crm_documents_profile_idx on public.ag_crm_documents(profile_key, created_at desc);
alter table public.ag_crm_documents enable row level security;
create policy "crm documents staff only" on public.ag_crm_documents
 for all to authenticated using ((select private.ag_is_staff())) with check ((select private.ag_is_staff()));
revoke all on public.ag_crm_documents from anon;
comment on table public.ag_crm_documents is 'Office CRM: staff-only files attached to a profile (profile_key = table:id of a record in that profile). Never shown to clients.';

-- Your own brands are client records marked with status 'brand' in the CRM.
alter table public.ag_crm_profile_settings drop constraint if exists ag_crm_profile_settings_status_override_check;
alter table public.ag_crm_profile_settings add constraint ag_crm_profile_settings_status_override_check
 check (status_override is null or status_override in ('active','prospect','past','internal','brand'));

alter table public.ag_crm_profile_settings add column if not exists category text check (category is null or char_length(category) <= 120);
alter table public.ag_crm_profile_settings add column if not exists brand text check (brand is null or char_length(brand) <= 120);
comment on column public.ag_crm_profile_settings.brand is 'Which of your brands this profile belongs to (e.g. AI Gents, Survivor Packet).';
