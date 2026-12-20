-- Office CRM: a website on every profile, and a staff-only value & billing sheet per profile.
-- The sheet lists each service with its full price and what is actually charged, so free and
-- trial clients show what is being given away. It never sends, charges or invoices. Additive only.

alter table public.ag_crm_profile_settings add column if not exists website text check (website is null or char_length(website) <= 300);
comment on column public.ag_crm_profile_settings.website is 'Website shown on the CRM profile, for clients whose account record has no website field.';

create table if not exists public.ag_crm_value_items(
 id uuid primary key default gen_random_uuid(),
 profile_key text not null check (char_length(profile_key) between 3 and 200),
 label text not null check (char_length(label) between 1 and 200),
 catalog_key text check (catalog_key is null or char_length(catalog_key) <= 60),
 billing text not null default 'one_time' check (billing in ('one_time','monthly')),
 quantity integer not null default 1 check (quantity between 1 and 999),
 value_cents integer check (value_cents is null or value_cents between 0 and 100000000),
 charged_cents integer not null default 0 check (charged_cents between 0 and 100000000),
 notes text check (notes is null or char_length(notes) <= 1000),
 sort_order integer not null default 0,
 created_by uuid default auth.uid(),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create index if not exists ag_crm_value_items_profile_idx on public.ag_crm_value_items(profile_key, sort_order, created_at);
alter table public.ag_crm_value_items enable row level security;
create policy "crm value items staff only" on public.ag_crm_value_items
 for all to authenticated using ((select private.ag_is_staff())) with check ((select private.ag_is_staff()));
revoke all on public.ag_crm_value_items from anon;
comment on table public.ag_crm_value_items is 'Office CRM value & billing sheet: full price (value_cents, per unit; null = no price set yet) and amount charged (charged_cents, per unit) for each service given to a profile. Planning only; never sends or charges.';
