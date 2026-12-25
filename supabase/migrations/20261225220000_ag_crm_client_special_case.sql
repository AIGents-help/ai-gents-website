-- One "Special case" switch per client (Dec 25, 2026). Off: every menu service bills the menu's
-- standard price. On: services with a typed price (ag_crm_features.special_case) bill that price.
-- Typed prices stay saved while the switch is off.
alter table public.ag_crm_billing add column if not exists special_case boolean not null default false;
-- Clients with special prices today start with the switch on, so no amount changes.
insert into public.ag_crm_billing (profile_key, special_case)
select distinct profile_key, true from public.ag_crm_features where special_case
on conflict (profile_key) do update set special_case = true;
