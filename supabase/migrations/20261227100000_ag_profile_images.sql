-- Profile images for The Office, and delete for every CRM record.
-- Client/brand logos live on the CRM profile (ag_crm_profile_settings.logo_url); profiles with no
-- logo show their website's icon. Team photos live in ag_people_photos. Images are stored in the
-- public "ag-avatars" bucket, which only staff can write to.
alter table public.ag_crm_profile_settings add column if not exists logo_url text;
do $$ begin
 alter table public.ag_crm_profile_settings add constraint ag_crm_profile_settings_logo_url_check
  check (logo_url is null or (logo_url ~ '^https://' and char_length(logo_url) <= 1000));
exception when duplicate_object then null; end $$;

create table if not exists public.ag_people_photos(
 user_id uuid primary key,
 photo_url text not null check (photo_url ~ '^https://' and char_length(photo_url) <= 1000),
 updated_by uuid default auth.uid(),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
alter table public.ag_people_photos enable row level security;
drop policy if exists "people photos staff manage" on public.ag_people_photos;
create policy "people photos staff manage" on public.ag_people_photos
 for all to authenticated using ((select private.ag_is_staff())) with check ((select private.ag_is_staff()));
revoke all on public.ag_people_photos from anon;
comment on table public.ag_people_photos is 'Office: profile photo per staff or team user (user_id = auth user). Staff manage.';

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('ag-avatars', 'ag-avatars', true, 3145728, array['image/png','image/jpeg','image/webp','image/gif'])
on conflict (id) do nothing;
drop policy if exists "ag avatars staff insert" on storage.objects;
create policy "ag avatars staff insert" on storage.objects for insert to authenticated
 with check (bucket_id = 'ag-avatars' and (select private.ag_is_staff()));
drop policy if exists "ag avatars staff delete" on storage.objects;
create policy "ag avatars staff delete" on storage.objects for delete to authenticated
 using (bucket_id = 'ag-avatars' and (select private.ag_is_staff()));

-- Website inquiries could only be read by staff; let staff delete them too.
drop policy if exists "Office staff delete inquiries" on public.inquiries;
create policy "Office staff delete inquiries" on public.inquiries for delete to authenticated
 using ((select private.ag_is_staff()));
