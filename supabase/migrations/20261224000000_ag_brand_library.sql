-- Office CRM: a staff-only brand library on every client and brand profile.
-- Logos, icons, mascots, colors, fonts, voice notes, taglines, photos, usage rules, and
-- "gap" rows for what is still missing or disputed. Additive only: no existing table changes.
-- Files live in the row (bytea, up to 10 MB) like ag_crm_documents, so they stay staff-only.
create table if not exists public.ag_brand_items(
 id uuid primary key default gen_random_uuid(),
 profile_key text not null check (char_length(profile_key) between 3 and 200),
 kind text not null check (kind in ('logo','icon','mascot','color','font','voice','tagline','photo','rule','gap')),
 name text not null check (char_length(name) between 1 and 200),
 variant text check (variant is null or char_length(variant) <= 200),
 value text check (value is null or char_length(value) <= 6000),
 details text check (details is null or char_length(details) <= 3000),
 source text check (source is null or char_length(source) <= 600),
 state text not null default 'approved' check (state in ('approved','check','retired')),
 sort_order integer not null default 0,
 file_name text check (file_name is null or char_length(file_name) between 1 and 255),
 content_type text check (content_type is null or char_length(content_type) <= 150),
 size_bytes integer check (size_bytes is null or size_bytes between 1 and 10485760),
 content bytea,
 file_url text check (file_url is null or (file_url ~ '^https://' and char_length(file_url) <= 1000)),
 created_by uuid default auth.uid(),
 updated_by uuid default auth.uid(),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 constraint ag_brand_items_file_ck check ((content is null) = (size_bytes is null)),
 constraint ag_brand_items_color_ck check (kind <> 'color' or value ~ '^#[0-9A-F]{6}$')
);
create index if not exists ag_brand_items_profile_idx on public.ag_brand_items(profile_key, kind, sort_order);
alter table public.ag_brand_items enable row level security;
create policy "brand items staff only" on public.ag_brand_items
 for all to authenticated using ((select private.ag_is_staff())) with check ((select private.ag_is_staff()));
revoke all on public.ag_brand_items from anon;
comment on table public.ag_brand_items is 'Office CRM: staff-only brand library per profile (profile_key = table:id of a record in that profile). Never shown to clients.';

-- Counts per profile and kind, so the CRM list can show who has what without loading files.
-- security_invoker keeps the table''s staff-only rule in force for whoever reads the view.
create or replace view public.ag_brand_summary with (security_invoker = true) as
 select profile_key, kind, count(*)::int as items, count(*) filter (where state = 'check')::int as to_check, max(updated_at) as created_at
 from public.ag_brand_items where state <> 'retired' group by profile_key, kind;
revoke all on public.ag_brand_summary from anon;
