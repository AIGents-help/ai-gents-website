-- Mailing or street address on a CRM profile, shown in the Contact card. Adds one optional field.
alter table public.ag_crm_profile_settings add column if not exists address text;
alter table public.ag_crm_profile_settings drop constraint if exists ag_crm_profile_settings_address_len;
alter table public.ag_crm_profile_settings add constraint ag_crm_profile_settings_address_len check (address is null or char_length(address) <= 500);
