-- Customer Exploration: stage, Facebook page (for businesses with no website) and last-looked time
-- on the existing per-profile settings. Additive only; same staff-only RLS as the table already has.
alter table public.ag_crm_profile_settings
 add column if not exists explore_stage text check (explore_stage is null or explore_stage in ('new','researching','report_ready','pitched','won','not_a_fit')),
 add column if not exists facebook_url text check (facebook_url is null or char_length(facebook_url) <= 300),
 add column if not exists explored_at timestamptz;
