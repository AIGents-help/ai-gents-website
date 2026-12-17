-- Office CRM investigation toolkit: saved results of the staff-only deep website check
-- (edge function office-investigate). Staff only; never read by the public AI Check or client pages.
create table if not exists public.ag_crm_investigations(
 id uuid primary key default gen_random_uuid(),
 profile_key text not null check (char_length(profile_key) between 3 and 200),
 url text not null check (char_length(url) between 4 and 2000),
 kind text not null default 'site_check' check (kind in ('site_check')),
 result jsonb not null default '{}'::jsonb,
 created_by uuid default auth.uid(),
 created_at timestamptz not null default now()
);
create index if not exists ag_crm_investigations_profile_idx on public.ag_crm_investigations(profile_key, created_at desc);
alter table public.ag_crm_investigations enable row level security;
create policy "crm investigations staff only" on public.ag_crm_investigations
 for all to authenticated using ((select private.ag_is_staff())) with check ((select private.ag_is_staff()));
revoke all on public.ag_crm_investigations from anon;
comment on table public.ag_crm_investigations is 'Office CRM investigation toolkit: saved deep website checks per profile (profile_key = table:id). Staff only. Not part of the public AI Check.';
