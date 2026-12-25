-- Office CRM: billing that shows what each client costs AI Gents and what we bill them.
-- Additive only: two new staff-only tables, no existing table or row changes.
--  * ag_crm_features: each feature we turn on for a client (website, domain, Google profile,
--    database...), what it costs us (null = not known yet) and how we charge for it.
--  * ag_crm_billing: who pays and how (bill-to details, auto-pay status, dates). It never holds
--    card or bank numbers: a check rejects any long run of digits in its text fields.
create table if not exists public.ag_crm_features(
 id uuid primary key default gen_random_uuid(),
 profile_key text not null check (char_length(profile_key) between 3 and 200),
 label text not null check (char_length(label) between 1 and 200),
 status text not null default 'to_do' check (status in ('live','in_progress','to_do','planned','stopped')),
 vendor text check (vendor is null or char_length(vendor) <= 120),
 cost_cents integer check (cost_cents is null or cost_cents between 0 and 100000000),
 cost_period text not null default 'monthly' check (cost_period in ('one_time','monthly','yearly')),
 cost_note text check (cost_note is null or char_length(cost_note) <= 600),
 charge text not null default 'monthly' check (charge in ('setup','monthly','own','none')),
 charge_cents integer check (charge_cents is null or charge_cents between 0 and 100000000),
 charge_period text check (charge_period is null or charge_period in ('one_time','monthly','yearly')),
 billable_item_id uuid references public.ag_billable_items(id) on delete set null,
 notes text check (notes is null or char_length(notes) <= 1000),
 sort_order integer not null default 0,
 created_by uuid default auth.uid(),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 constraint ag_crm_features_own_ck check (charge <> 'own' or (charge_cents is not null and charge_period is not null))
);
create index if not exists ag_crm_features_profile_idx on public.ag_crm_features(profile_key, sort_order);
alter table public.ag_crm_features enable row level security;
create policy "crm features staff only" on public.ag_crm_features
 for all to authenticated using ((select private.ag_is_staff())) with check ((select private.ag_is_staff()));
revoke all on public.ag_crm_features from anon;
comment on table public.ag_crm_features is 'Office CRM: features turned on for a client, our cost (null = unknown) and how we charge. Staff only.';

create table if not exists public.ag_crm_billing(
 profile_key text primary key check (char_length(profile_key) between 3 and 200),
 bill_to text check (bill_to is null or char_length(bill_to) <= 200),
 contact_name text check (contact_name is null or char_length(contact_name) <= 200),
 email text check (email is null or char_length(email) <= 320),
 phone text check (phone is null or char_length(phone) <= 40),
 address text check (address is null or char_length(address) <= 500),
 pay_method text not null default 'unknown' check (pay_method in ('unknown','stripe_card','stripe_bank','check','cash','zelle','venmo','other')),
 autopay text not null default 'not_set_up' check (autopay in ('not_set_up','link_sent','active','paused','cancelled')),
 setup_paid_on date,
 monthly_starts date,
 stripe_customer_id text check (stripe_customer_id is null or stripe_customer_id ~ '^cus_[A-Za-z0-9]{6,60}$'),
 notes text check (notes is null or char_length(notes) <= 2000),
 updated_by uuid default auth.uid(),
 updated_at timestamptz not null default now(),
 constraint ag_crm_billing_no_numbers_ck check (
  regexp_replace(coalesce(bill_to,'') || ' ' || coalesce(address,'') || ' ' || coalesce(notes,''), '[\s.-]', '', 'g') !~ '[0-9]{12,}')
);
alter table public.ag_crm_billing enable row level security;
create policy "crm billing staff only" on public.ag_crm_billing
 for all to authenticated using ((select private.ag_is_staff())) with check ((select private.ag_is_staff()));
revoke all on public.ag_crm_billing from anon;
comment on table public.ag_crm_billing is 'Office CRM: who pays and how, per profile. Never card or bank numbers. Staff only.';
