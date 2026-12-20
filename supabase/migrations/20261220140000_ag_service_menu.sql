-- AI Gents service menu: group, description, one-time and monthly prices, unit and minimum
-- quantity on each service, an on/off switch (active), and per-client price overrides on the
-- Services & billing sheet. charged_cents null now means "charging the full value". Additive.
alter table public.ag_billable_items add column if not exists group_name text check (group_name is null or char_length(group_name) <= 120);
alter table public.ag_billable_items add column if not exists description text check (description is null or char_length(description) <= 600);
alter table public.ag_billable_items add column if not exists monthly_cents integer check (monthly_cents is null or monthly_cents between 0 and 100000000);
alter table public.ag_billable_items add column if not exists unit text not null default 'flat' check (unit in ('flat','each','hour','article'));
alter table public.ag_billable_items add column if not exists min_quantity integer not null default 1 check (min_quantity between 1 and 9999);
alter table public.ag_billable_items add column if not exists sort_order integer not null default 0;
update public.ag_billable_items set monthly_cents = price_cents, price_cents = null where billing = 'monthly' and monthly_cents is null;
alter table public.ag_crm_value_items add column if not exists value_override boolean not null default false;
alter table public.ag_crm_value_items alter column charged_cents drop not null;
alter table public.ag_crm_value_items alter column charged_cents drop default;
